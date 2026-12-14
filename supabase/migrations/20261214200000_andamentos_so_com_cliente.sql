-- Módulo 35 — Em andamento só com cliente e histórico com o que foi tratado (14/12/2026, D169).
--
-- 1) Todo caso tem cliente. Além do nº de sinistro/apólice, CPF/CNPJ e e-mail do cliente, o
--    cliente é achado pelo NOME no assunto (só quando um único cliente bate). Sem cliente, o
--    e-mail não abre caso. A aba "A vincular" deixa de existir.
-- 2) Cada e-mail no histórico guarda um trecho curto do que foi tratado (texto novo, sem a
--    conversa citada nem assinatura; até 300 caracteres). Muda a D150 (antes: só o assunto).

alter table public.andamento_movimentos
  add column trecho text check (length(trecho) <= 400);

-- Texto para busca de nomes: maiúsculas, sem acento, só letras e números, com espaço nas pontas.
create or replace function seguranca.texto_busca(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select ' ' || trim(regexp_replace(regexp_replace(upper(translate(coalesce(p, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')), '[^A-Z0-9]', ' ', 'g'), '\s+', ' ', 'g')) || ' '
$$;
revoke all on function seguranca.texto_busca(text) from public, anon;

-- Formas do nome que valem para achar o cliente num assunto: o nome inteiro, sem LTDA/ME/EPP
-- e sem LTDA + preposições. Formas só com palavras genéricas ("TRANSPORTES") não valem.
create or replace function seguranca.chaves_nome(p text)
returns setof text
language sql
immutable
set search_path = ''
as $$
  with base as (select trim(seguranca.texto_busca(p)) as k),
  formas as (
    select k as f from base
    union
    select trim(regexp_replace(regexp_replace(k, '\m(LTDA|ME|EPP|EIRELI|S A|SA)\M', ' ', 'g'), '\s+', ' ', 'g')) from base
    union
    select trim(regexp_replace(regexp_replace(k,
      '\m(LTDA|ME|EPP|EIRELI|S A|SA|EM RECUPERACAO JUDICIAL|E|DE|DA|DO|DOS|DAS)\M', ' ', 'g'), '\s+', ' ', 'g')) from base
  )
  select f from formas, lateral (
    select string_agg(w, ' ') as uteis
      from regexp_split_to_table(f, ' ') w
     where w <> '' and w not in ('TRANSPORTES', 'TRANSPORTE', 'LOGISTICA', 'LOGISTICAS', 'COMERCIO', 'SERVICOS',
                                 'SERVICO', 'EXPRESS', 'CARGAS', 'CARGA', 'RODOVIARIO', 'RODOVIARIOS', 'EMPRESA',
                                 'INDUSTRIA', 'LOCACOES', 'SOLUCOES', 'SEGUROS')
  ) u
  where length(f) >= 6 and u.uteis is not null and (length(u.uteis) >= 3 or length(f) >= 8)
$$;
revoke all on function seguranca.chaves_nome(text) from public, anon;

-- Cliente pelo nome citado no texto (assunto + histórico). Só devolve quando UM cliente bate.
-- Segunda chance, só no assunto: a primeira palavra de uma empresa, quando é única no cadastro
-- (ex.: "BRAVUS TRANSPORTES" → Bravus Transportes e Logística Ltda).
create or replace function seguranca.cliente_por_nome(p_texto text, p_assunto text default null)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_t text := seguranca.texto_busca(p_texto);
  v_s text := seguranca.texto_busca(coalesce(p_assunto, p_texto));
  v uuid[];
begin
  if length(v_t) < 8 then
    return null;
  end if;
  select array_agg(distinct c.id) into v
    from public.clientes c
    cross join lateral (select seguranca.chaves_nome(c.nome) union select seguranca.chaves_nome(c.nome_fantasia)) k(chave)
   where strpos(v_t, ' ' || k.chave || ' ') > 0;
  if cardinality(v) = 1 then
    return v[1];
  elsif cardinality(v) > 1 then
    return null;
  end if;

  with palavras as (
    select c.id, w, ord, c.documento,
           seguranca.texto_busca(c.nome) ~ ' (LTDA|EIRELI|ME|EPP|S A|SA|TRANSPORTES|TRANSPORTE|LOGISTICA|COMERCIO|INDUSTRIA|SERVICOS) ' as empresa
      from public.clientes c
      cross join lateral regexp_split_to_table(trim(seguranca.texto_busca(c.nome)), ' ') with ordinality as t(w, ord)
  ), unicas as (
    select w from palavras group by w having count(distinct id) = 1
  )
  select array_agg(distinct p.id) into v
    from palavras p join unicas u using (w)
   where p.ord = 1 and p.empresa and length(regexp_replace(coalesce(p.documento, ''), '[^0-9A-Z]', '', 'g')) = 14
     and length(p.w) >= 5 and p.w !~ '^[0-9]+$'
     and p.w not in ('TRANSPORTES', 'TRANSPORTE', 'LOGISTICA', 'COMERCIO', 'SERVICOS', 'EMPRESA', 'INDUSTRIA',
                     'CONDOMINIO', 'SUPER', 'GRUPO', 'NOVA', 'NOVO', 'BRASIL')
     and strpos(v_s, ' ' || p.w || ' ') > 0;
  return case when cardinality(v) = 1 then v[1] end;
end;
$$;
revoke all on function seguranca.cliente_por_nome(text, text) from public, anon, authenticated;

-- Núcleo do histórico: sem cliente (nem pela apólice, sinistro, documento, e-mail ou nome),
-- não abre caso. Guarda o trecho do e-mail.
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
  v_trecho text := nullif(left(trim(coalesce(p ->> 'trecho', '')), 400), '');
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
  if v_cli is null then
    v_cli := seguranca.cliente_por_nome(coalesce(p ->> 'titulo', '') || ' ' || v_resumo, p ->> 'titulo');
  end if;
  if v_cli is null then
    return null;
  end if;

  select a.id into v_id from public.andamentos a
   where a.situacao = 'aberto' and a.tipo = v_tipo
     and ((v_sin is not null and a.sinistro_id = v_sin)
       or (v_sin is null and v_ap is not null and a.apolice_id = v_ap)
       or (v_ap is null and a.cliente_id = v_cli and a.apolice_id is null))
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
       set sinistro_id = coalesce(a.sinistro_id, v_sin), apolice_id = coalesce(a.apolice_id, v_ap)
     where a.id = v_id and (a.sinistro_id is null and v_sin is not null or a.apolice_id is null and v_ap is not null);
  end if;

  -- O mesmo e-mail chega nas caixas de várias pessoas: entra uma vez só.
  if exists (select 1 from public.andamento_movimentos m
              where m.andamento_id = v_id and m.quando = v_quando and m.resumo = v_resumo) then
    update public.andamento_movimentos m set trecho = v_trecho
     where m.andamento_id = v_id and m.quando = v_quando and m.resumo = v_resumo
       and m.trecho is null and v_trecho is not null;
    return v_id;
  end if;
  insert into public.andamento_movimentos (andamento_id, quando, tipo, pessoa, usuario_id, resumo, trecho, id_externo)
  values (v_id, v_quando, coalesce(p ->> 'mov_tipo', 'nota'), left(p ->> 'pessoa', 300),
          nullif(p ->> 'usuario_id', '')::uuid, v_resumo, v_trecho, nullif(p ->> 'id_externo', ''))
  on conflict (andamento_id, id_externo) do nothing;
  update public.andamentos set ultimo_movimento_em = greatest(ultimo_movimento_em, v_quando) where id = v_id;

  -- Renovação: os e-mails movem a etapa (Módulo 28). 'Renovada', 'Perdida' e 'Não renovar' são à mão.
  if v_tipo = 'renovacao' and v_ap is not null then
    update public.andamentos a
       set renovacao_id = coalesce(a.renovacao_id, (select r.id from public.renovacoes r where r.apolice_id = v_ap))
     where a.id = v_id and a.renovacao_id is null;
    if coalesce(p ->> 'mov_tipo', 'nota') in ('recebido', 'enviado') then
      update public.renovacoes r
         set etapa = case
               when coalesce(p ->> 'mov_tipo', '') = 'enviado'
                    and (coalesce(p ->> 'titulo', '') ~* 'proposta' or v_resumo ~* 'proposta') then 'proposta_enviada'
               when r.etapa = 'a_iniciar' then 'em_cotacao'
               else r.etapa end
       where r.apolice_id = v_ap and r.etapa in ('a_iniciar', 'em_cotacao');
    end if;
  end if;
  return v_id;
end;
$$;
revoke all on function seguranca.andamento_registrar(jsonb) from public, anon, authenticated;

-- Recebidos: o trecho vem da leitura da caixa (reconhecido.trecho).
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
    'trecho', new.reconhecido ->> 'trecho',
    'id_externo', 'in:' || new.id_externo,
    'origem', 'email'));
  return null;
end;
$$;
revoke all on function seguranca.andamento_de_email_recebido() from public, anon, authenticated;

-- Enviados: p.trecho.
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
    'trecho', p ->> 'trecho',
    'id_externo', 'out:' || (p ->> 'id_externo'),
    'origem', 'email'));
end;
$$;
revoke all on function public.andamento_registrar_enviado(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.andamento_registrar_enviado(uuid, jsonb) to service_role;

-- Caso aberto à mão: precisa achar o cliente pela referência.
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
  if nullif(trim(p_referencia), '') is null then
    raise exception 'Informe o nº da apólice, do sinistro ou o CPF/CNPJ do cliente.' using errcode = '22023';
  end if;
  select * into r from seguranca.andamento_resolver(p_referencia);
  if r.cliente_id is null then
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
    'sinistro', count(*) filter (where tipo = 'sinistro'))
  from public.andamentos where situacao = 'aberto'
$$;
revoke all on function public.contar_andamentos() from public, anon;
grant execute on function public.contar_andamentos() to authenticated;

-- Movimentos de e-mail ainda sem trecho (a rotina do Outlook busca o texto e preenche).
create or replace function public.andamento_movimentos_sem_trecho(p_usuario uuid, p_limite int default 20)
returns table (id uuid, id_externo text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.id_externo from public.andamento_movimentos m
   where m.usuario_id = p_usuario and m.trecho is null and m.id_externo ~ '^(in|out):'
   order by m.quando desc
   limit least(greatest(p_limite, 1), 100)
$$;
revoke all on function public.andamento_movimentos_sem_trecho(uuid, int) from public, anon, authenticated;
grant execute on function public.andamento_movimentos_sem_trecho(uuid, int) to service_role;

-- Grava o trecho ('' quando o e-mail não tem texto próprio ou não existe mais: não tenta de novo).
create or replace function public.andamento_gravar_trecho(p_id uuid, p_trecho text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.andamento_movimentos set trecho = left(coalesce(trim(p_trecho), ''), 400)
   where id = p_id and trecho is null
$$;
revoke all on function public.andamento_gravar_trecho(uuid, text) from public, anon, authenticated;
grant execute on function public.andamento_gravar_trecho(uuid, text) to service_role;

-- Limpeza: liga pelo nome os casos sem cliente; o que não for identificado sai (os e-mails,
-- apólices e sinistros não são tocados).
update public.andamentos a
   set cliente_id = x.cli
  from (
    select a2.id, seguranca.cliente_por_nome(
             a2.titulo || ' ' || coalesce((select string_agg(m.resumo, ' ') from public.andamento_movimentos m
                                            where m.andamento_id = a2.id), ''),
             a2.titulo) as cli
      from public.andamentos a2
     where a2.cliente_id is null
  ) x
 where a.id = x.id and x.cli is not null;
delete from public.andamentos where cliente_id is null;

alter table public.andamentos drop constraint andamentos_cliente_id_fkey;
alter table public.andamentos
  alter column cliente_id set not null,
  add constraint andamentos_cliente_id_fkey foreign key (cliente_id) references public.clientes (id) on delete cascade;
