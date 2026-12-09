-- =====================================================================================
-- Módulo 26 — Em andamento (D150)
-- Casos de endosso, renovação, cotação e sinistro com o histórico (o quê, quando, quem),
-- preenchidos sozinhos pelos e-mails recebidos e enviados das três caixas e também à mão.
-- Guarda só o assunto e um resumo de uma linha; o texto do e-mail nunca é gravado.
-- =====================================================================================

create table public.andamentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('endosso', 'renovacao', 'cotacao', 'sinistro')),
  titulo text not null check (length(trim(titulo)) between 1 and 200),
  cliente_id uuid references public.clientes (id) on delete set null,
  apolice_id uuid references public.apolices (id) on delete set null,
  sinistro_id uuid references public.sinistros (id) on delete set null,
  renovacao_id uuid references public.renovacoes (id) on delete set null,
  referencia text check (length(referencia) <= 120),
  situacao text not null default 'aberto' check (situacao in ('aberto', 'encerrado')),
  origem text not null default 'manual' check (origem in ('manual', 'email')),
  ultimo_movimento_em timestamptz not null default now(),
  encerrado_em timestamptz,
  encerrado_por uuid references public.perfis (id) on delete set null,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.andamentos is
  'Casos em andamento (endosso, renovação, cotação, sinistro). Sem texto de e-mail: só assunto e resumo.';
create index andamentos_abertos_idx on public.andamentos (tipo, ultimo_movimento_em desc) where situacao = 'aberto';
create index andamentos_cliente_idx on public.andamentos (cliente_id);
create index andamentos_apolice_idx on public.andamentos (apolice_id);
create index andamentos_sinistro_idx on public.andamentos (sinistro_id);

create table public.andamento_movimentos (
  id uuid primary key default gen_random_uuid(),
  andamento_id uuid not null references public.andamentos (id) on delete cascade,
  quando timestamptz not null default now(),
  tipo text not null check (tipo in ('recebido', 'enviado', 'nota', 'situacao')),
  pessoa text check (length(pessoa) <= 300),
  usuario_id uuid references public.perfis (id) on delete set null,
  resumo text not null check (length(trim(resumo)) between 1 and 600),
  id_externo text check (length(id_externo) <= 420),
  criado_em timestamptz not null default now(),
  unique (andamento_id, id_externo)
);
create index andamento_movimentos_caso_idx on public.andamento_movimentos (andamento_id, quando desc);

alter table public.andamentos enable row level security;
alter table public.andamento_movimentos enable row level security;
-- Todos os usuários ativos veem tudo (D02/12); caso sem cliente: qualquer usuário ativo.
create policy "andamentos: quem vê o cliente lê" on public.andamentos
  for select to authenticated using (
    case when cliente_id is null then (select seguranca.usuario_ativo())
         else (select seguranca.pode_ver_cliente(cliente_id)) end);
create policy "andamento_movimentos: quem vê o caso lê" on public.andamento_movimentos
  for select to authenticated using (
    exists (select 1 from public.andamentos a where a.id = andamento_id));
-- Gravação só pelas funções abaixo.

create trigger andamentos_auditoria after insert or update or delete on public.andamentos
  for each row execute function seguranca.registrar_auditoria();
create trigger andamentos_atualizado_em before update on public.andamentos
  for each row execute function seguranca.tocar_atualizado_em();
create trigger andamento_movimentos_auditoria after insert or update or delete on public.andamento_movimentos
  for each row execute function seguranca.registrar_auditoria();

-- Assunto sem "RE:", "ENC:", "FW:" etc., para agrupar a conversa.
create or replace function seguranca.assunto_limpo(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(trim(regexp_replace(coalesce(p, ''), '^(\s*(re|res|enc|fw|fwd|tr|rv)\s*:\s*)+', '', 'i')), 200), '')
$$;
revoke all on function seguranca.assunto_limpo(text) from public, anon;
grant execute on function seguranca.assunto_limpo(text) to authenticated, service_role;

-- Acha cliente/apólice/sinistro por um texto: nº de sinistro, nº de apólice/proposta ou CPF/CNPJ.
create or replace function seguranca.andamento_resolver(p_texto text)
returns table (cliente_id uuid, apolice_id uuid, sinistro_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_num text := seguranca.normalizar_numero(p_texto);
  v_doc text := upper(regexp_replace(coalesce(p_texto, ''), '[^0-9A-Za-z]', '', 'g'));
begin
  if v_num is null then
    return;
  end if;
  return query
    select s.cliente_id, s.apolice_id, s.id from public.sinistros s
     where seguranca.normalizar_numero(s.numero_sinistro) = v_num
     order by s.criado_em desc limit 1;
  if found then return; end if;
  return query
    select a.cliente_id, a.id, null::uuid from public.apolices a
     where seguranca.normalizar_numero(a.numero_apolice) = v_num
        or seguranca.normalizar_numero(a.numero_proposta) = v_num
     order by a.inicio_vigencia desc limit 1;
  if found then return; end if;
  return query
    select c.id, null::uuid, null::uuid from public.clientes c where c.documento = v_doc limit 1;
end;
$$;
revoke all on function seguranca.andamento_resolver(text) from public, anon, authenticated;

-- Núcleo: acha o caso aberto do mesmo assunto (sinistro, apólice, cliente ou conversa) ou abre
-- um novo, e acrescenta o movimento. Devolve o id do caso.
-- p: tipo, cliente_id, apolice_id, sinistro_id, referencia, titulo, quando, mov_tipo, pessoa,
--    usuario_id, resumo, id_externo, origem
create or replace function seguranca.andamento_registrar(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text := p ->> 'tipo';
  v_cli uuid := nullif(p ->> 'cliente_id', '')::uuid;
  v_ap uuid := nullif(p ->> 'apolice_id', '')::uuid;
  v_sin uuid := nullif(p ->> 'sinistro_id', '')::uuid;
  v_ref text := nullif(left(trim(p ->> 'referencia'), 120), '');
  v_quando timestamptz := coalesce(nullif(p ->> 'quando', '')::timestamptz, now());
  v_resumo text := left(trim(p ->> 'resumo'), 600);
  v_id uuid;
begin
  if v_tipo not in ('endosso', 'renovacao', 'cotacao', 'sinistro') or coalesce(v_resumo, '') = '' then
    return null;
  end if;
  if v_sin is not null then
    select s.apolice_id, s.cliente_id into v_ap, v_cli from public.sinistros s where s.id = v_sin;
  end if;
  if v_ap is not null and v_cli is null then
    select a.cliente_id into v_cli from public.apolices a where a.id = v_ap;
  end if;

  select a.id into v_id from public.andamentos a
   where a.situacao = 'aberto' and a.tipo = v_tipo
     and ((v_sin is not null and a.sinistro_id = v_sin)
       or (v_sin is null and v_ap is not null and a.apolice_id = v_ap)
       or (v_ap is null and v_cli is not null and a.cliente_id = v_cli and a.apolice_id is null)
       or (v_cli is null and v_ref is not null and a.cliente_id is null and a.referencia = v_ref))
   order by (a.sinistro_id is not distinct from v_sin) desc, a.ultimo_movimento_em desc
   limit 1;

  if v_id is null then
    insert into public.andamentos (tipo, titulo, cliente_id, apolice_id, sinistro_id, renovacao_id, referencia,
                                   origem, ultimo_movimento_em, criado_por)
    values (v_tipo, coalesce(seguranca.assunto_limpo(p ->> 'titulo'), '(sem assunto)'), v_cli, v_ap, v_sin,
            case when v_tipo = 'renovacao' and v_ap is not null
                 then (select r.id from public.renovacoes r where r.apolice_id = v_ap) end,
            v_ref, coalesce(p ->> 'origem', 'manual'), v_quando, nullif(p ->> 'usuario_id', '')::uuid)
    returning id into v_id;
  else
    update public.andamentos a
       set sinistro_id = coalesce(a.sinistro_id, v_sin), apolice_id = coalesce(a.apolice_id, v_ap),
           cliente_id = coalesce(a.cliente_id, v_cli)
     where a.id = v_id and (a.sinistro_id is null and v_sin is not null or a.apolice_id is null and v_ap is not null);
  end if;

  -- O mesmo e-mail chega nas caixas de várias pessoas: entra uma vez só.
  if exists (select 1 from public.andamento_movimentos m
              where m.andamento_id = v_id and m.quando = v_quando and m.resumo = v_resumo) then
    return v_id;
  end if;
  insert into public.andamento_movimentos (andamento_id, quando, tipo, pessoa, usuario_id, resumo, id_externo)
  values (v_id, v_quando, coalesce(p ->> 'mov_tipo', 'nota'), left(p ->> 'pessoa', 300),
          nullif(p ->> 'usuario_id', '')::uuid, v_resumo, nullif(p ->> 'id_externo', ''))
  on conflict (andamento_id, id_externo) do nothing;
  update public.andamentos set ultimo_movimento_em = greatest(ultimo_movimento_em, v_quando) where id = v_id;
  return v_id;
end;
$$;
revoke all on function seguranca.andamento_registrar(jsonb) from public, anon, authenticated;

-- E-mails RECEBIDOS: o que a leitura da caixa de entrada (Módulo 13.1) reconhece como endosso,
-- renovação, cotação ou sinistro vira movimento do caso.
create or replace function seguranca.andamento_de_email_recebido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assunto text := coalesce(seguranca.assunto_limpo(new.assunto), '(sem assunto)');
begin
  perform seguranca.andamento_registrar(jsonb_build_object(
    'tipo', new.categoria,
    'cliente_id', new.cliente_id,
    'apolice_id', new.apolice_id,
    'sinistro_id', new.sinistro_id,
    'referencia', coalesce(new.reconhecido -> 'sinistros' ->> 0, new.reconhecido -> 'apolices' ->> 0, lower(v_assunto)),
    'titulo', v_assunto,
    'quando', new.recebido_em,
    'mov_tipo', 'recebido',
    'pessoa', new.remetente,
    'usuario_id', new.usuario_id,
    'resumo', left('E-mail recebido: ' || v_assunto, 600),
    'id_externo', 'in:' || new.id_externo,
    'origem', 'email'));
  return null;
end;
$$;
revoke all on function seguranca.andamento_de_email_recebido() from public, anon, authenticated;
create trigger emails_processados_andamento after insert on public.emails_processados
  for each row when (new.categoria in ('endosso', 'renovacao', 'cotacao', 'sinistro'))
  execute function seguranca.andamento_de_email_recebido();

-- E-mails ENVIADOS (rotina do Outlook, chave secreta). p: categoria, destinatarios[], pessoa,
-- apolices[], sinistros[], documentos[] (já normalizados), quando, assunto, id_externo.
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
  return seguranca.andamento_registrar(jsonb_build_object(
    'tipo', p ->> 'categoria',
    'cliente_id', v_cli, 'apolice_id', v_apo, 'sinistro_id', v_sin,
    'referencia', coalesce(v_si[1], v_ap[1], lower(v_assunto)),
    'titulo', v_assunto,
    'quando', p ->> 'quando',
    'mov_tipo', 'enviado',
    'pessoa', left(coalesce(p ->> 'pessoa', array_to_string(v_emails, ', ')), 300),
    'usuario_id', p_usuario,
    'resumo', left('E-mail enviado: ' || v_assunto, 600),
    'id_externo', 'out:' || (p ->> 'id_externo'),
    'origem', 'email'));
end;
$$;
revoke all on function public.andamento_registrar_enviado(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.andamento_registrar_enviado(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------- Telas
-- Lista (RLS vale).
create or replace function public.andamentos_listar(p_tipo text default null, p_situacao text default 'aberto')
returns table (
  id uuid, tipo text, titulo text, situacao text, origem text, referencia text,
  cliente_id uuid, cliente_nome text, apolice_id uuid, numero_apolice text, ramo text, seguradora text,
  sinistro_id uuid, numero_sinistro text, renovacao_id uuid,
  ultimo_movimento_em timestamptz, movimentos bigint, ultimo_resumo text, ultima_pessoa text, criado_em timestamptz
)
language sql
stable
set search_path = ''
as $$
  select a.id, a.tipo, a.titulo, a.situacao, a.origem, a.referencia,
         a.cliente_id, c.nome, a.apolice_id, ap.numero_apolice, r.nome, s.nome,
         a.sinistro_id, si.numero_sinistro, a.renovacao_id,
         a.ultimo_movimento_em,
         (select count(*) from public.andamento_movimentos m where m.andamento_id = a.id),
         u.resumo, coalesce(pu.nome, u.pessoa), a.criado_em
    from public.andamentos a
    left join public.clientes c on c.id = a.cliente_id
    left join public.apolices ap on ap.id = a.apolice_id
    left join public.ramos r on r.id = ap.ramo_id
    left join public.seguradoras s on s.id = ap.seguradora_id
    left join public.sinistros si on si.id = a.sinistro_id
    left join lateral (select m.resumo, m.pessoa, m.usuario_id, m.tipo from public.andamento_movimentos m
                        where m.andamento_id = a.id order by m.quando desc limit 1) u on true
    left join public.perfis pu on pu.id = u.usuario_id and u.tipo in ('nota', 'situacao')
   where (p_tipo is null or a.tipo = p_tipo)
     and (p_situacao is null or a.situacao = p_situacao)
   order by a.ultimo_movimento_em desc
   limit 300
$$;
revoke all on function public.andamentos_listar(text, text) from public, anon;
grant execute on function public.andamentos_listar(text, text) to authenticated;

-- Contagem dos abertos (Início e abas).
create or replace function public.contar_andamentos()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'endosso', count(*) filter (where tipo = 'endosso'),
    'renovacao', count(*) filter (where tipo = 'renovacao'),
    'cotacao', count(*) filter (where tipo = 'cotacao'),
    'sinistro', count(*) filter (where tipo = 'sinistro'),
    'a_vincular', count(*) filter (where cliente_id is null))
  from public.andamentos where situacao = 'aberto'
$$;
revoke all on function public.contar_andamentos() from public, anon;
grant execute on function public.contar_andamentos() to authenticated;

-- Novo caso à mão. p_referencia: nº de apólice, de sinistro ou CPF/CNPJ (opcional).
create or replace function public.andamento_criar(p_tipo text, p_titulo text, p_referencia text default null, p_nota text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_id uuid;
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_tipo not in ('endosso', 'renovacao', 'cotacao', 'sinistro') or coalesce(trim(p_titulo), '') = '' then
    raise exception 'Informe o tipo e o título.' using errcode = '22023';
  end if;
  select * into r from seguranca.andamento_resolver(p_referencia);
  if nullif(trim(p_referencia), '') is not null and r.cliente_id is null then
    raise exception 'Não achei apólice, sinistro ou cliente com "%".', trim(p_referencia) using errcode = '22023';
  end if;
  insert into public.andamentos (tipo, titulo, cliente_id, apolice_id, sinistro_id, renovacao_id, referencia, origem)
  values (p_tipo, left(trim(p_titulo), 200), r.cliente_id, r.apolice_id, r.sinistro_id,
          case when p_tipo = 'renovacao' and r.apolice_id is not null
               then (select x.id from public.renovacoes x where x.apolice_id = r.apolice_id) end,
          nullif(left(trim(p_referencia), 120), ''), 'manual')
  returning id into v_id;
  insert into public.andamento_movimentos (andamento_id, tipo, usuario_id, resumo)
  values (v_id, 'nota', auth.uid(), left(coalesce(nullif(trim(p_nota), ''), 'Caso aberto.'), 600));
  return v_id;
end;
$$;
revoke all on function public.andamento_criar(text, text, text, text) from public, anon;
grant execute on function public.andamento_criar(text, text, text, text) to authenticated;

-- Anotação à mão no histórico.
create or replace function public.andamento_anotar(p_id uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cli uuid;
begin
  select cliente_id into v_cli from public.andamentos where id = p_id;
  if not found or not (case when v_cli is null then seguranca.usuario_ativo() else seguranca.pode_editar_cliente(v_cli) end) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if coalesce(trim(p_texto), '') = '' then
    raise exception 'Escreva o andamento.' using errcode = '22023';
  end if;
  insert into public.andamento_movimentos (andamento_id, tipo, usuario_id, resumo)
  values (p_id, 'nota', auth.uid(), left(trim(p_texto), 600));
  update public.andamentos set ultimo_movimento_em = now() where id = p_id;
end;
$$;
revoke all on function public.andamento_anotar(uuid, text) from public, anon;
grant execute on function public.andamento_anotar(uuid, text) to authenticated;

-- Encerrar ou reabrir.
create or replace function public.andamento_situacao(p_id uuid, p_situacao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.andamentos;
begin
  select * into a from public.andamentos where id = p_id;
  if a.id is null or not (case when a.cliente_id is null then seguranca.usuario_ativo() else seguranca.pode_editar_cliente(a.cliente_id) end) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_situacao not in ('aberto', 'encerrado') then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  if a.situacao = p_situacao then
    return;
  end if;
  update public.andamentos
     set situacao = p_situacao,
         encerrado_em = case when p_situacao = 'encerrado' then now() end,
         encerrado_por = case when p_situacao = 'encerrado' then auth.uid() end,
         ultimo_movimento_em = now()
   where id = p_id;
  insert into public.andamento_movimentos (andamento_id, tipo, usuario_id, resumo)
  values (p_id, 'situacao', auth.uid(), case when p_situacao = 'encerrado' then 'Caso encerrado.' else 'Caso reaberto.' end);
end;
$$;
revoke all on function public.andamento_situacao(uuid, text) from public, anon;
grant execute on function public.andamento_situacao(uuid, text) to authenticated;

-- Vincular um caso (de e-mail sem cliente achado) por nº de apólice, de sinistro ou CPF/CNPJ.
create or replace function public.andamento_vincular(p_id uuid, p_referencia text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if not exists (select 1 from public.andamentos where id = p_id) or not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into r from seguranca.andamento_resolver(p_referencia);
  if r.cliente_id is null then
    raise exception 'Não achei apólice, sinistro ou cliente com "%".', trim(coalesce(p_referencia, '')) using errcode = '22023';
  end if;
  update public.andamentos a
     set cliente_id = r.cliente_id, apolice_id = coalesce(r.apolice_id, a.apolice_id),
         sinistro_id = coalesce(r.sinistro_id, a.sinistro_id),
         renovacao_id = coalesce(a.renovacao_id, case when a.tipo = 'renovacao' and coalesce(r.apolice_id, a.apolice_id) is not null
                          then (select x.id from public.renovacoes x where x.apolice_id = coalesce(r.apolice_id, a.apolice_id)) end)
   where a.id = p_id;
  insert into public.andamento_movimentos (andamento_id, tipo, usuario_id, resumo)
  values (p_id, 'situacao', auth.uid(), left('Vinculado por "' || trim(p_referencia) || '".', 600));
end;
$$;
revoke all on function public.andamento_vincular(uuid, text) from public, anon;
grant execute on function public.andamento_vincular(uuid, text) to authenticated;
