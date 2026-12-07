-- Módulo 13.1 — Leitura dos e-mails do Outlook (modo gratuito, sem IA, por regras).
-- A Bússola lê a caixa de entrada de cada usuário conectado. E-mail que não é de seguro é ignorado e
-- nada dele fica guardado. O reconhecido gera ações automáticas (documento, endosso, sinistro,
-- emissão), cada uma reversível, e entra no relatório diário (18h) do dono da caixa.
-- As ações rodam como o dono da caixa (auth.uid = usuário), com origem "email" na auditoria.

-- Origem nova na auditoria.
alter table public.auditoria drop constraint if exists auditoria_origem_check;
alter table public.auditoria add constraint auditoria_origem_check
  check (origem in ('web', 'whatsapp', 'ia', 'sistema', 'email'));

-- Domínios de e-mail extras da seguradora (além do site e dos e-mails dos contatos cadastrados).
alter table public.seguradoras add column dominios_email text[] not null default '{}';
comment on column public.seguradoras.dominios_email is 'Domínios de onde a seguradora manda e-mails (ex.: portoseguro.com.br). O do site e dos contatos já valem.';

-- Estado da leitura de e-mails por conexão.
alter table public.integracoes_outlook
  add column emails_ativo boolean not null default false,
  add column emails_desde timestamptz,
  add column emails_delta_link text,
  add column emails_ultima_leitura timestamptz;

-- E-mails reconhecidos (só os de seguro). Guardamos o resumo, não o texto do e-mail.
create table public.emails_processados (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  id_externo text not null check (length(id_externo) <= 400),
  recebido_em timestamptz not null,
  remetente text not null check (length(remetente) <= 320),
  assunto text check (length(assunto) <= 500),
  link_outlook text check (length(link_outlook) <= 2000),
  categoria text not null check (categoria in (
    'apolice_emitida', 'endosso', 'sinistro', 'boleto', 'renovacao', 'cotacao', 'cliente', 'outro')),
  seguradora_id uuid references public.seguradoras (id) on delete set null,
  cliente_id uuid references public.clientes (id) on delete set null,
  apolice_id uuid references public.apolices (id) on delete set null,
  sinistro_id uuid references public.sinistros (id) on delete set null,
  situacao text not null check (situacao in ('feito', 'pendente', 'desfeito', 'resolvido')),
  resumo text not null check (length(resumo) <= 1000),
  reconhecido jsonb not null default '{}'::jsonb, -- números achados (apólice, sinistro, CPF/CNPJ, placa)
  acoes jsonb not null default '[]'::jsonb,       -- o que foi feito (para desfazer)
  relatado boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (usuario_id, id_externo)
);
create index emails_processados_usuario_idx on public.emails_processados (usuario_id, recebido_em desc);
create index emails_processados_cliente_idx on public.emails_processados (cliente_id);
create index emails_processados_apolice_idx on public.emails_processados (apolice_id);
create index emails_processados_sinistro_idx on public.emails_processados (sinistro_id);
create index emails_processados_seguradora_idx on public.emails_processados (seguradora_id);
comment on table public.emails_processados is 'E-mails de seguro lidos do Outlook: resumo e ações. Cada um vê só os seus. Retenção de 1 ano.';

alter table public.emails_processados enable row level security;
create policy "emails_processados: dono lê" on public.emails_processados
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "emails_processados: dono marca como resolvido" on public.emails_processados
  for update to authenticated using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

-- Regras de leitura por seguradora (Cadastros → Leitura de e-mails): palavras do assunto que indicam
-- o tipo e expressões para achar os números no texto/PDF daquela seguradora.
create table public.modelos_leitura_email (
  id uuid primary key default gen_random_uuid(),
  seguradora_id uuid references public.seguradoras (id) on delete cascade, -- nulo = vale para todas
  categoria text not null check (categoria in ('apolice_emitida', 'endosso', 'sinistro', 'boleto', 'renovacao', 'cotacao')),
  assunto_contem text check (length(assunto_contem) <= 200),
  regex_apolice text check (length(regex_apolice) <= 300),
  regex_sinistro text check (length(regex_sinistro) <= 300),
  regex_endosso text check (length(regex_endosso) <= 300),
  ativo boolean not null default true,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index modelos_leitura_email_seguradora_idx on public.modelos_leitura_email (seguradora_id);
create index modelos_leitura_email_criado_por_idx on public.modelos_leitura_email (criado_por);
alter table public.modelos_leitura_email enable row level security;
create policy "modelos_leitura_email: usuários ativos leem" on public.modelos_leitura_email
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "modelos_leitura_email: usuários ativos gravam" on public.modelos_leitura_email
  for all to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create trigger modelos_leitura_email_auditoria after insert or update or delete on public.modelos_leitura_email
  for each row execute function seguranca.registrar_auditoria();
create trigger modelos_leitura_email_atualizado_em before update on public.modelos_leitura_email
  for each row execute function seguranca.tocar_atualizado_em();

-- =====================================================================================
-- Funções das rotinas do sistema (service_role). Rodam "como" o dono da caixa.
-- =====================================================================================

create or replace function seguranca.agir_como(p_usuario uuid)
returns void
language sql
set search_path = ''
as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_usuario, 'role', 'authenticated')::text, true),
         set_config('app.origem', 'email', true);
$$;
revoke all on function seguranca.agir_como(uuid) from public, anon, authenticated;

-- Contexto para reconhecer remetentes: domínios das seguradoras e e-mails dos clientes.
create or replace function public.email_contexto()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'seguradoras', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'dominios', d.dominios))
        from public.seguradoras s
        cross join lateral (
          select coalesce(array_agg(distinct lower(x)) filter (where x is not null and x <> ''), '{}') as dominios
            from (
              select unnest(s.dominios_email) as x
              union all
              select regexp_replace(lower(s.site), '^(https?://)?(www\.)?([^/:]+).*$', '\3')
              union all
              select split_part(lower(c.email), '@', 2) from public.contatos_seguradora c where c.seguradora_id = s.id
            ) t
        ) d
       where s.ativa), '[]'::jsonb),
    'clientes', coalesce((
      select jsonb_agg(jsonb_build_object('email', e.email, 'cliente_id', e.cliente_id))
        from (
          select lower(email) as email, id as cliente_id from public.clientes where email is not null
          union
          select lower(email), cliente_id from public.contatos_cliente where email is not null
        ) e), '[]'::jsonb),
    'modelos', coalesce((select jsonb_agg(to_jsonb(m)) from public.modelos_leitura_email m where m.ativo), '[]'::jsonb)
  );
$$;

-- Acha apólices, sinistros e clientes pelos números reconhecidos.
create or replace function public.email_achar(
  p_apolices text[], p_sinistros text[], p_documentos text[], p_placas text[], p_seguradora uuid
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ap as (
    select a.id, a.cliente_id, a.seguradora_id, a.numero_apolice, a.numero_proposta, a.emitida_em, a.cancelada_em,
           case when seguranca.normalizar_numero(a.numero_apolice) = any (p_apolices) then 'apolice' else 'proposta' end as achado_por
      from public.apolices a
     where (seguranca.normalizar_numero(a.numero_apolice) = any (p_apolices)
            or seguranca.normalizar_numero(a.numero_proposta) = any (p_apolices))
       and (p_seguradora is null or a.seguradora_id = p_seguradora)
     limit 10
  ),
  ap_placa as (
    select distinct a.id, a.cliente_id, a.seguradora_id, a.numero_apolice, a.numero_proposta, a.emitida_em, a.cancelada_em,
           'placa' as achado_por
      from public.bens b
      join public.itens_apolice i on i.bem_id = b.id
      join public.apolices a on a.id = i.apolice_id
     where cardinality(p_placas) > 0 and upper(replace(b.placa, '-', '')) = any (p_placas)
       and a.cancelada_em is null and current_date between a.inicio_vigencia and a.fim_vigencia
       and (p_seguradora is null or a.seguradora_id = p_seguradora)
     limit 5
  ),
  si as (
    select s.id, s.apolice_id, s.cliente_id, s.numero_sinistro, s.etapa
      from public.sinistros s
     where seguranca.normalizar_numero(s.numero_sinistro) = any (p_sinistros)
     limit 5
  ),
  cl as (
    select c.id, c.nome
      from public.clientes c
     where regexp_replace(coalesce(c.documento, ''), '[^0-9A-Za-z]', '', 'g') = any (p_documentos)
     limit 5
  )
  select jsonb_build_object(
    'apolices', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from ap union select * from ap_placa) x), '[]'::jsonb),
    'sinistros', coalesce((select jsonb_agg(to_jsonb(si)) from si), '[]'::jsonb),
    'clientes', coalesce((select jsonb_agg(to_jsonb(cl)) from cl), '[]'::jsonb)
  );
$$;

-- PDF já guardado? (evita duplicar a mesma apólice reenviada)
create or replace function public.email_documento_por_hash(p_hash text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select v.documento_id from public.documento_versoes v
    join public.documentos d on d.id = v.documento_id and d.excluido_em is null
   where v.hash_sha256 = p_hash limit 1;
$$;

-- Guarda um PDF recebido por e-mail como documento do cliente (já enviado ao Storage pela rotina).
create or replace function public.email_registrar_documento(
  p_usuario uuid, p_documento uuid, p_cliente uuid, p_apolice uuid, p_endosso uuid, p_sinistro uuid,
  p_tipo text, p_nome text, p_caminho text, p_nome_arquivo text, p_tamanho bigint, p_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo uuid;
begin
  perform seguranca.agir_como(p_usuario);
  select id into v_tipo from public.tipos_documento where nome = p_tipo limit 1;
  if v_tipo is null then
    select id into v_tipo from public.tipos_documento where nome = 'Outro' limit 1;
  end if;
  insert into public.documentos (id, cliente_id, apolice_id, endosso_id, sinistro_id, tipo_id, nome, descricao, enviado_por)
  values (p_documento, p_cliente, p_apolice, p_endosso, p_sinistro, v_tipo, left(p_nome, 200),
          'Recebido por e-mail e guardado automaticamente.', p_usuario);
  insert into public.documento_versoes (documento_id, versao, caminho, nome_arquivo, tamanho, mime, hash_sha256, enviado_por)
  values (p_documento, 1, p_caminho, left(p_nome_arquivo, 200), p_tamanho, 'application/pdf', p_hash, p_usuario);
  return p_documento;
end;
$$;

-- Proposta virou apólice: grava o número e a data de emissão.
create or replace function public.email_emitir_apolice(p_usuario uuid, p_apolice uuid, p_numero text, p_data date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.apolices;
begin
  perform seguranca.agir_como(p_usuario);
  select * into a from public.apolices where id = p_apolice;
  if a.id is null or a.cancelada_em is not null or (a.numero_apolice is not null and a.emitida_em is not null) then
    return null;
  end if;
  update public.apolices
     set numero_apolice = coalesce(numero_apolice, left(p_numero, 60)), emitida_em = coalesce(emitida_em, p_data)
   where id = p_apolice;
  return jsonb_build_object('tipo', 'apolice_emitida', 'id', p_apolice,
                            'numero_antes', a.numero_apolice, 'emitida_antes', a.emitida_em);
end;
$$;

-- Endosso emitido pela seguradora (sem mudanças de itens: essas continuam na tela da apólice).
create or replace function public.email_registrar_endosso(
  p_usuario uuid, p_apolice uuid, p_numero text, p_tipo text, p_data date, p_descricao text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform seguranca.agir_como(p_usuario);
  if p_numero is not null then
    select id into v_id from public.endossos
     where apolice_id = p_apolice and seguranca.normalizar_numero(numero_endosso) = seguranca.normalizar_numero(p_numero);
    if v_id is not null then
      return null; -- já registrado
    end if;
  end if;
  insert into public.endossos (apolice_id, numero_endosso, tipo, data_emissao, descricao, status, criado_por)
  values (p_apolice, left(p_numero, 60), coalesce(p_tipo, 'outro'), p_data, left(p_descricao, 2000), 'emitido', p_usuario)
  returning id into v_id;
  return v_id;
end;
$$;

-- Sinistro: atualiza o existente (andamento/número) ou abre um novo na apólice.
create or replace function public.email_sinistro(
  p_usuario uuid, p_apolice uuid, p_sinistro uuid, p_numero text, p_data date, p_texto text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sinistros;
  v_andamento uuid;
  v_novo uuid;
begin
  perform seguranca.agir_como(p_usuario);
  if p_sinistro is not null then
    select * into s from public.sinistros where id = p_sinistro;
  elsif p_apolice is not null then
    -- Sinistro aberto na Bússola sem número ainda: o e-mail traz o número da seguradora.
    select * into s from public.sinistros
     where apolice_id = p_apolice and numero_sinistro is null and etapa not in ('indenizado', 'negado', 'encerrado')
     order by criado_em desc limit 1;
  end if;
  if s.id is not null then
    if s.numero_sinistro is null and p_numero is not null then
      update public.sinistros set numero_sinistro = left(p_numero, 60),
             etapa = case when etapa = 'comunicado' then 'aberto' else etapa end
       where id = s.id;
    end if;
    insert into public.sinistro_andamentos (sinistro_id, texto, usuario_id)
    values (s.id, left(p_texto, 3000), p_usuario) returning id into v_andamento;
    return jsonb_build_object('tipo', 'sinistro_atualizado', 'id', s.id, 'andamento', v_andamento,
                              'numero_antes', s.numero_sinistro, 'etapa_antes', s.etapa);
  end if;
  if p_apolice is null then
    return null;
  end if;
  insert into public.sinistros (apolice_id, cliente_id, responsavel_id, numero_sinistro, etapa, data_ocorrencia,
                                data_aviso_seguradora, descricao, criado_por)
  select a.id, a.cliente_id, p_usuario, left(p_numero, 60), case when p_numero is null then 'comunicado' else 'aberto' end,
         coalesce(p_data, current_date), current_date, left(p_texto, 5000), p_usuario
    from public.apolices a where a.id = p_apolice
  returning id into v_novo;
  return jsonb_build_object('tipo', 'sinistro_criado', 'id', v_novo);
end;
$$;

-- Registra o e-mail lido (com o resumo e as ações), uma vez por e-mail.
create or replace function public.email_registrar(p_usuario uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.emails_processados (usuario_id, id_externo, recebido_em, remetente, assunto, link_outlook,
                                         categoria, seguradora_id, cliente_id, apolice_id, sinistro_id, situacao,
                                         resumo, reconhecido, acoes)
  values (p_usuario, p ->> 'id_externo', (p ->> 'recebido_em')::timestamptz, left(p ->> 'remetente', 320),
          left(p ->> 'assunto', 500), left(p ->> 'link_outlook', 2000), p ->> 'categoria',
          (p ->> 'seguradora_id')::uuid, (p ->> 'cliente_id')::uuid, (p ->> 'apolice_id')::uuid, (p ->> 'sinistro_id')::uuid,
          p ->> 'situacao', left(p ->> 'resumo', 1000), coalesce(p -> 'reconhecido', '{}'), coalesce(p -> 'acoes', '[]'))
  on conflict (usuario_id, id_externo) do nothing
  returning id into v_id;
  return v_id;
end;
$$;

-- Já processado? (a rotina não repete um e-mail)
create or replace function public.email_ja_processado(p_usuario uuid, p_ids text[])
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select id_externo from public.emails_processados where usuario_id = p_usuario and id_externo = any (p_ids);
$$;

revoke all on function public.email_contexto() from public, anon, authenticated;
revoke all on function public.email_achar(text[], text[], text[], text[], uuid) from public, anon, authenticated;
revoke all on function public.email_documento_por_hash(text) from public, anon, authenticated;
revoke all on function public.email_registrar_documento(uuid, uuid, uuid, uuid, uuid, uuid, text, text, text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.email_emitir_apolice(uuid, uuid, text, date) from public, anon, authenticated;
revoke all on function public.email_registrar_endosso(uuid, uuid, text, text, date, text) from public, anon, authenticated;
revoke all on function public.email_sinistro(uuid, uuid, uuid, text, date, text) from public, anon, authenticated;
revoke all on function public.email_registrar(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.email_ja_processado(uuid, text[]) from public, anon, authenticated;
grant execute on function public.email_contexto() to service_role;
grant execute on function public.email_achar(text[], text[], text[], text[], uuid) to service_role;
grant execute on function public.email_documento_por_hash(text) to service_role;
grant execute on function public.email_registrar_documento(uuid, uuid, uuid, uuid, uuid, uuid, text, text, text, text, bigint, text) to service_role;
grant execute on function public.email_emitir_apolice(uuid, uuid, text, date) to service_role;
grant execute on function public.email_registrar_endosso(uuid, uuid, text, text, date, text) to service_role;
grant execute on function public.email_sinistro(uuid, uuid, uuid, text, date, text) to service_role;
grant execute on function public.email_registrar(uuid, jsonb) to service_role;
grant execute on function public.email_ja_processado(uuid, text[]) to service_role;

-- =====================================================================================
-- Desfazer (pelo dono da caixa ou pelo admin, na tela "E-mails lidos").
-- =====================================================================================
create or replace function public.email_desfazer(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.emails_processados;
  a jsonb;
begin
  select * into e from public.emails_processados where id = p_id;
  if e.id is null or not (e.usuario_id = auth.uid() or seguranca.eh_admin()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if e.situacao <> 'feito' then
    return e.situacao;
  end if;
  perform set_config('app.origem', 'email', true);
  -- Na ordem inversa de execução.
  for a in select x from jsonb_array_elements(e.acoes) with ordinality t(x, n) order by n desc loop
    case a ->> 'tipo'
      when 'documento' then
        update public.documentos set excluido_em = now(), excluido_por = auth.uid()
         where id = (a ->> 'id')::uuid and excluido_em is null;
      when 'endosso' then
        delete from public.endossos where id = (a ->> 'id')::uuid;
      when 'sinistro_criado' then
        delete from public.sinistros where id = (a ->> 'id')::uuid;
      when 'sinistro_atualizado' then
        delete from public.sinistro_andamentos where id = (a ->> 'andamento')::uuid;
        update public.sinistros set numero_sinistro = a ->> 'numero_antes', etapa = a ->> 'etapa_antes'
         where id = (a ->> 'id')::uuid;
      when 'apolice_emitida' then
        update public.apolices set numero_apolice = a ->> 'numero_antes', emitida_em = (a ->> 'emitida_antes')::date
         where id = (a ->> 'id')::uuid;
      else null;
    end case;
  end loop;
  update public.emails_processados set situacao = 'desfeito' where id = p_id;
  return 'desfeito';
end;
$$;
revoke all on function public.email_desfazer(uuid) from public, anon;
grant execute on function public.email_desfazer(uuid) to authenticated;

-- =====================================================================================
-- Relatório diário (18h): aviso para cada dono de caixa com o que foi feito e o que ficou pendente.
-- Retenção: e-mails lidos somem depois de 1 ano. Espaço de arquivos: aviso ao admin acima de 80%.
-- =====================================================================================
create or replace function public.rotina_relatorio_emails()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exec bigint;
  v_avisos int := 0;
  r record;
  v_usado bigint;
  u uuid;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina) values ('relatorio_emails') returning id into v_exec;

  for r in
    select usuario_id, count(*) filter (where situacao = 'feito') as feitos,
           count(*) filter (where situacao = 'pendente') as pendentes
      from public.emails_processados
     where not relatado
     group by usuario_id
  loop
    if seguranca.notificar(r.usuario_id, 'sistema', 'Relatório dos e-mails de hoje',
         format('%s ação(ões) feita(s) automaticamente; %s e-mail(s) precisam de você.', r.feitos, r.pendentes),
         '/emails', format('emails:relatorio:%s', (now() at time zone 'America/Sao_Paulo')::date), null, now()) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;
  update public.emails_processados set relatado = true where not relatado;

  delete from public.emails_processados where criado_em < now() - interval '1 year';

  select coalesce(sum((metadata ->> 'size')::bigint), 0) into v_usado from storage.objects where bucket_id = 'documentos';
  if v_usado > 0.8 * 1024 * 1024 * 1024 then
    for u in select id from public.perfis where ativo and papel = 'admin' loop
      perform seguranca.notificar(u, 'sistema', 'Espaço de arquivos acima de 80%',
        format('Os documentos ocupam %s MB de 1024 MB do plano gratuito.', round(v_usado / 1048576.0)),
        '/documentos', format('espaco:80:%s', to_char(now(), 'YYYY-MM')), null, now());
    end loop;
  end if;

  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso', detalhes = jsonb_build_object('avisos', v_avisos)
   where id = v_exec;
  return jsonb_build_object('avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_relatorio_emails() from public, anon;
grant execute on function public.rotina_relatorio_emails() to authenticated;

select cron.schedule('bussola-relatorio-emails', '0 21 * * *', $$select public.rotina_relatorio_emails()$$);
