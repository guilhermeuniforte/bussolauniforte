-- Módulo 41 — Fluxo completo do seguro acompanhado pelos e-mails (15/12/2026, D176).
-- Etapas: cotação solicitada → em tratativa → propostas liberadas → propostas apresentadas →
-- seguro fechado → proposta efetivada → (aguardando emissão) → apólice emitida → enviada ao
-- segurado → averbando → fatura gerada. Cada etapa guarda a primeira data e o e-mail que a provou.
-- O funil de Prospecções anda junto e há alertas quando o fluxo para. Também: e-mails pendentes
-- voltam a ser lidos (releitura desde 01/12/2026).

create table public.jornada_etapas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  etapa text not null check (etapa in ('cotacao_solicitada', 'tratativa', 'propostas_liberadas', 'propostas_apresentadas',
                                       'fechado', 'efetivada', 'emitida', 'enviada_segurado', 'averbando', 'fatura')),
  quando timestamptz not null default now(),
  email_assunto text check (length(email_assunto) <= 300),
  email_link text check (length(email_link) <= 2000),
  origem text not null default 'email' check (origem in ('email', 'manual', 'sistema')),
  criado_por uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (cliente_id, etapa)
);
create index jornada_etapas_cliente_idx on public.jornada_etapas (cliente_id, quando);
alter table public.jornada_etapas enable row level security;
create policy "jornada_etapas: usuário ativo lê" on public.jornada_etapas
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "jornada_etapas: usuário ativo desmarca" on public.jornada_etapas
  for delete to authenticated using ((select seguranca.usuario_ativo()) and origem = 'manual');
-- Gravação pelas funções abaixo.

create or replace function seguranca.ordem_jornada(p_etapa text)
returns int
language sql
immutable
set search_path = ''
as $$
  select array_position(array['cotacao_solicitada', 'tratativa', 'propostas_liberadas', 'propostas_apresentadas',
                               'fechado', 'efetivada', 'emitida', 'enviada_segurado', 'averbando', 'fatura'], p_etapa)
$$;
revoke all on function seguranca.ordem_jornada(text) from public, anon;

-- Registra a etapa (fica a primeira data) e avança a oportunidade de seguro novo do cliente.
create or replace function seguranca.registrar_jornada(p_cliente uuid, p_etapa text, p_quando timestamptz,
                                                      p_assunto text, p_link text, p_usuario uuid,
                                                      p_origem text default 'email')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_funil text;
  v_ordem text[] := array['lead', 'qualificacao', 'cotacao', 'proposta_enviada', 'negociacao'];
  o record;
begin
  if p_cliente is null or seguranca.ordem_jornada(p_etapa) is null then
    return;
  end if;
  insert into public.jornada_etapas (cliente_id, etapa, quando, email_assunto, email_link, origem, criado_por)
  values (p_cliente, p_etapa, coalesce(p_quando, now()), left(p_assunto, 300), left(p_link, 2000), p_origem, p_usuario)
  on conflict (cliente_id, etapa) do update
    set quando = least(public.jornada_etapas.quando, excluded.quando),
        email_assunto = case when excluded.quando < public.jornada_etapas.quando then excluded.email_assunto
                             else public.jornada_etapas.email_assunto end,
        email_link = case when excluded.quando < public.jornada_etapas.quando then excluded.email_link
                          else public.jornada_etapas.email_link end;

  v_funil := case
    when seguranca.ordem_jornada(p_etapa) <= 2 then 'cotacao'
    when seguranca.ordem_jornada(p_etapa) <= 4 then 'proposta_enviada'
    else 'negociacao' end;
  if p_etapa = 'fatura' or p_etapa = 'averbando' then
    return; -- depois da apólice, o funil já é "ganha"
  end if;
  -- A oportunidade nunca derruba a leitura do e-mail.
  begin
  select x.id, x.etapa into o from public.oportunidades x
   where x.cliente_id = p_cliente and x.tipo = 'seguro_novo' and x.etapa not in ('ganha', 'perdida')
   order by x.criado_em desc limit 1;
  if o.id is null then
    if exists (select 1 from public.clientes c where c.id = p_cliente and c.status = 'prospect') then
      perform public.email_oportunidade_prospect(coalesce(p_usuario, (select c.corretor_responsavel_id from public.clientes c where c.id = p_cliente)),
                                                 p_cliente, v_funil, null, p_assunto);
    end if;
  elsif array_position(v_ordem, v_funil) > coalesce(array_position(v_ordem, o.etapa), 0) then
    perform set_config('app.origem', 'email', true);
    update public.oportunidades set etapa = v_funil where id = o.id;
  end if;
  exception when others then
    null;
  end;
end;
$$;
revoke all on function seguranca.registrar_jornada(uuid, text, timestamptz, text, text, uuid, text) from public, anon, authenticated;

-- Rotina dos e-mails (chave secreta).
create or replace function public.email_jornada_etapa(p_usuario uuid, p_cliente uuid, p_etapa text,
                                                     p_quando timestamptz, p_assunto text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  select seguranca.registrar_jornada(p_cliente, p_etapa, p_quando, p_assunto, p_link, p_usuario);
$$;
revoke all on function public.email_jornada_etapa(uuid, uuid, text, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.email_jornada_etapa(uuid, uuid, text, timestamptz, text, text) to service_role;

-- Marcar a etapa à mão (quem usa o sistema), na linha do tempo do cliente.
create or replace function public.jornada_marcar(p_cliente uuid, p_etapa text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if seguranca.ordem_jornada(p_etapa) is null then
    raise exception 'Etapa inválida.' using errcode = '22023';
  end if;
  perform seguranca.registrar_jornada(p_cliente, p_etapa, now(), 'Marcado à mão', null, auth.uid(), 'manual');
end;
$$;
revoke all on function public.jornada_marcar(uuid, text) from public, anon;
grant execute on function public.jornada_marcar(uuid, text) to authenticated;

-- Fatura (Faturamento): a primeira de cada cliente marca "fatura gerada".
create or replace function seguranca.jornada_por_fatura()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.situacao = 'enviada' then
    perform seguranca.registrar_jornada((select a.cliente_id from public.apolices a where a.id = new.apolice_id),
      'fatura', coalesce(new.enviada_em, now()), new.email_assunto, new.email_link, new.enviada_por, 'sistema');
  end if;
  return null;
end;
$$;
revoke all on function seguranca.jornada_por_fatura() from public, anon, authenticated;
create trigger faturas_jornada after insert or update of situacao on public.faturas
  for each row execute function seguranca.jornada_por_fatura();

-- Apólice cadastrada pelo e-mail enviado ao segurado: etapas "emitida" e "enviada ao segurado".
create or replace function seguranca.jornada_por_apolice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.observacoes like 'Cadastrada pelo Bússola a partir do e-mail%' then
    perform seguranca.registrar_jornada(new.cliente_id, 'enviada_segurado', now(), 'Apólice ' || coalesce(new.numero_apolice, new.numero_proposta, ''), null, new.criado_por, 'sistema');
  end if;
  return null;
end;
$$;
revoke all on function seguranca.jornada_por_apolice() from public, anon, authenticated;
create trigger apolices_jornada after insert on public.apolices
  for each row execute function seguranca.jornada_por_apolice();

-- E-mails enviados: a etapa vem em p.jornada.
create or replace function public.andamento_registrar_enviado(p_usuario uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emails text[] := (select coalesce(array_agg(lower(x)), '{}') from jsonb_array_elements_text(coalesce(p -> 'destinatarios', '[]')) x);
  v_ap text[] := (select coalesce(array_agg(x), '{}') from jsonb_array_elements_text(coalesce(p -> 'apolices', '[]')) x);
  v_si text[] := (select coalesce(array_agg(x), '{}') from jsonb_array_elements_text(coalesce(p -> 'sinistros', '[]')) x);
  v_do text[] := (select coalesce(array_agg(x), '{}') from jsonb_array_elements_text(coalesce(p -> 'documentos', '[]')) x);
  v_assunto text := coalesce(seguranca.assunto_limpo(p ->> 'assunto'), '(sem assunto)');
  v_cli uuid;
  v_apo uuid;
  v_sin uuid;
  v_and uuid;
begin
  if p ->> 'categoria' not in ('endosso', 'renovacao', 'cotacao', 'sinistro') then
    return null;
  end if;
  select s.id into v_sin from public.sinistros s
   where seguranca.normalizar_numero(s.numero_sinistro) = any (v_si) order by s.criado_em desc limit 1;
  select a.id into v_apo from public.apolices a
   where seguranca.normalizar_numero(a.numero_apolice) = any (v_ap)
      or seguranca.normalizar_numero(a.numero_proposta) = any (v_ap)
   order by a.inicio_vigencia desc limit 1;
  select c.id into v_cli from public.clientes c where c.documento = any (v_do) limit 1;
  if v_cli is null then
    select x.id into v_cli from (
      select c.id from public.clientes c where lower(c.email) = any (v_emails)
      union all
      select k.cliente_id from public.contatos_cliente k where lower(k.email) = any (v_emails) or k.emails && v_emails
    ) x limit 1;
  end if;
  v_and := seguranca.andamento_registrar(jsonb_build_object(
    'tipo', p ->> 'categoria',
    'cliente_id', v_cli, 'apolice_id', v_apo, 'sinistro_id', v_sin,
    'referencia', coalesce(v_si[1], v_ap[1], lower(v_assunto)),
    'titulo', v_assunto,
    'quando', p ->> 'quando',
    'mov_tipo', 'enviado',
    'pessoa', left(coalesce(p ->> 'pessoa', array_to_string(v_emails, ', ')), 300),
    'usuario_id', p_usuario,
    'resumo', left('E-mail enviado: ' || v_assunto, 600),
    'trecho', p ->> 'trecho',
    'id_externo', 'out:' || (p ->> 'id_externo'),
    'origem', 'email'));
  -- Fluxo do seguro (Módulo 41): etapa reconhecida no e-mail enviado.
  if v_and is not null and nullif(p ->> 'jornada', '') is not null then
    perform seguranca.registrar_jornada((select a.cliente_id from public.andamentos a where a.id = v_and),
      p ->> 'jornada', coalesce(nullif(p ->> 'quando', '')::timestamptz, now()), v_assunto, p ->> 'link', p_usuario);
  end if;
  return v_and;
end;
$$;
revoke all on function public.andamento_registrar_enviado(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.andamento_registrar_enviado(uuid, jsonb) to service_role;

-- Alertas diários quando o fluxo para (para os corretores do cliente).
create or replace function public.rotina_jornadas()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  u uuid;
  v_n int := 0;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  for r in
    with ult as (
      select distinct on (j.cliente_id) j.cliente_id, j.etapa, j.quando
        from public.jornada_etapas j order by j.cliente_id, seguranca.ordem_jornada(j.etapa) desc
    )
    select ult.*, c.nome, c.corretor_responsavel_id,
           case
             when ult.etapa = 'propostas_apresentadas' and ult.quando < now() - interval '7 days'
               then 'Propostas apresentadas há mais de 7 dias, sem resposta do cliente.'
             when ult.etapa = 'efetivada' and ult.quando < now() - interval '20 days'
               then 'Efetivada há mais de 20 dias e a apólice ainda não foi emitida.'
             when ult.etapa = 'enviada_segurado' and ult.quando < now() - interval '35 days'
                  and exists (select 1 from public.apolices a where a.cliente_id = ult.cliente_id and a.tipo = 'aberta_averbavel'
                                and a.cancelada_em is null and a.fim_vigencia >= current_date)
               then 'Apólice enviada ao segurado há mais de 35 dias e nenhuma averbação ou fatura apareceu.'
           end as alerta
      from ult join public.clientes c on c.id = ult.cliente_id
  loop
    continue when r.alerta is null;
    for u in
      select r.corretor_responsavel_id where r.corretor_responsavel_id is not null
      union
      select k.perfil_id from public.cliente_corretores cc join public.corretores k on k.id = cc.corretor_id
       where cc.cliente_id = r.cliente_id and k.perfil_id is not null
    loop
      if seguranca.notificar(u, 'sistema', 'Fluxo do seguro parado', left(r.nome || ': ' || r.alerta, 500),
           '/clientes/' || r.cliente_id || '?aba=fluxo', format('jornada:%s:%s', r.cliente_id, r.etapa), 'jornada', now()) is not null then
        v_n := v_n + 1;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('avisos', v_n);
end;
$$;
revoke all on function public.rotina_jornadas() from public, anon;
grant execute on function public.rotina_jornadas() to authenticated;
select cron.schedule('bussola-jornadas-diaria', '20 9 * * *', $$select public.rotina_jornadas()$$);

-- Releitura: e-mail que ficou pendente é lido de novo (ex.: o cliente foi cadastrado depois).
create or replace function public.email_ja_processado(p_usuario uuid, p_ids text[])
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select id_externo from public.emails_processados
   where usuario_id = p_usuario and id_externo = any (p_ids) and situacao <> 'pendente';
$$;
revoke all on function public.email_ja_processado(uuid, text[]) from public, anon, authenticated;
grant execute on function public.email_ja_processado(uuid, text[]) to service_role;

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
  on conflict (usuario_id, id_externo) do update
    set categoria = excluded.categoria, seguradora_id = excluded.seguradora_id, cliente_id = excluded.cliente_id,
        apolice_id = excluded.apolice_id, sinistro_id = excluded.sinistro_id, situacao = excluded.situacao,
        resumo = excluded.resumo, reconhecido = excluded.reconhecido, acoes = excluded.acoes
    where public.emails_processados.situacao = 'pendente'
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.email_registrar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.email_registrar(uuid, jsonb) to service_role;

-- Pendente que ganhou cliente na releitura também abre o caso em Em andamento.
drop trigger emails_processados_andamento on public.emails_processados;
create trigger emails_processados_andamento after insert or update of cliente_id on public.emails_processados
  for each row when (new.categoria in ('endosso', 'renovacao', 'cotacao', 'sinistro') and new.cliente_id is not null)
  execute function seguranca.andamento_de_email_recebido();

-- Prospect pessoa física (seguro auto, residencial etc.): pelo CPF citado ou, sem CPF, pelo nome
-- completo (3+ palavras) do assunto. Mesmo fluxo: fechando, vira cliente ativo.
create or replace function public.email_criar_prospect(p_usuario uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text := coalesce(nullif(p ->> 'tipo', ''), 'pj');
  v_doc text := nullif(upper(regexp_replace(coalesce(p ->> 'documento', ''), '[^0-9A-Za-z]', '', 'g')), '');
  v_nome text := left(trim(coalesce(p ->> 'nome', '')), 200);
  v_id uuid;
  v_corretor uuid := coalesce(
    (select x.id from public.perfis x where lower(x.email) = lower(p ->> 'remetente') and x.ativo limit 1), p_usuario);
begin
  if v_nome = '' or v_tipo not in ('pj', 'pf')
     or (v_tipo = 'pj' and coalesce(length(v_doc), 0) <> 14)
     or (v_tipo = 'pf' and v_doc is not null and length(v_doc) <> 11)
     or (v_tipo = 'pf' and v_doc is null and array_length(regexp_split_to_array(v_nome, '\s+'), 1) < 3) then
    return null;
  end if;
  if v_doc is not null then
    select c.id into v_id from public.clientes c where c.documento = v_doc limit 1;
  else
    select c.id into v_id from public.clientes c
     where seguranca.texto_busca(c.nome) = seguranca.texto_busca(v_nome) limit 1;
  end if;
  if v_id is not null then
    return v_id;
  end if;
  perform seguranca.agir_como(p_usuario);
  insert into public.clientes (tipo, nome, nome_fantasia, documento, email, telefone, cnae, status, origem,
                               corretor_responsavel_id, criado_por, observacoes)
  values (v_tipo, v_nome, nullif(left(trim(coalesce(p ->> 'nome_fantasia', '')), 200), ''), v_doc,
          nullif(lower(trim(coalesce(p ->> 'email', ''))), ''), nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), ''),
          nullif(left(coalesce(p ->> 'cnae', ''), 200), ''), 'prospect', 'prospeccao', v_corretor, p_usuario,
          left('Prospect cadastrado pelo e-mail: ' || coalesce(p ->> 'assunto', ''), 1000))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.email_criar_prospect(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.email_criar_prospect(uuid, jsonb) to service_role;
