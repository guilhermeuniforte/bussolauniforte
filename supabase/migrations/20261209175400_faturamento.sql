-- =====================================================================================
-- Módulo 25 — Faturamento (D149)
-- Apólices abertas/averbáveis (transporte) faturam todo mês: o cliente averba as cargas no
-- mês M (competência) e a fatura (boleto) vence no fim do mês M+1. A lista de faturas
-- esperadas é calculada pelas apólices; a tabela `faturas` guarda só o envio de cada uma
-- (enviada, sem movimento ou de volta a pendente), marcado à mão ou pelos e-mails enviados.
-- =====================================================================================

create table public.faturas (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  competencia date not null check (extract(day from competencia) = 1),
  situacao text not null check (situacao in ('pendente', 'enviada', 'dispensada')),
  enviada_em timestamptz,
  enviada_por uuid references public.perfis (id) on delete set null,
  origem text not null default 'manual' check (origem in ('manual', 'email')),
  email_assunto text check (length(email_assunto) <= 300),
  observacoes text check (length(observacoes) <= 500),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (apolice_id, competencia)
);
comment on table public.faturas is
  'Envio das faturas mensais das apólices averbáveis (uma por apólice e competência). Guarda só o assunto do e-mail, nunca o texto.';
create index faturas_competencia_idx on public.faturas (competencia);

alter table public.faturas enable row level security;
create policy "faturas: quem vê o cliente lê" on public.faturas
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_apolice(apolice_id))));
-- Gravação só pelas funções abaixo (marcar_faturas e a leitura dos e-mails).

create trigger faturas_auditoria after insert or update or delete on public.faturas
  for each row execute function seguranca.registrar_auditoria();
create trigger faturas_atualizado_em before update on public.faturas
  for each row execute function seguranca.tocar_atualizado_em();

-- Vencimento padrão: último dia do mês seguinte à competência.
create or replace function seguranca.vencimento_fatura(p_competencia date)
returns date
language sql
immutable
set search_path = ''
as $$ select (p_competencia + interval '2 months - 1 day')::date $$;
revoke all on function seguranca.vencimento_fatura(date) from public, anon;
grant execute on function seguranca.vencimento_fatura(date) to authenticated, service_role;

-- Apólices que faturam numa competência: abertas/averbáveis com vigência no mês e não
-- canceladas antes dele.
create or replace function seguranca.apolices_faturaveis(p_competencia date)
returns setof public.apolices
language sql
stable
set search_path = ''
as $$
  select a.* from public.apolices a
   where a.tipo = 'aberta_averbavel'
     and a.inicio_vigencia <= (p_competencia + interval '1 month - 1 day')::date
     and a.fim_vigencia >= p_competencia
     and (a.cancelada_em is null or a.cancelada_em > p_competencia)
$$;
-- SECURITY INVOKER: o RLS de apolices continua valendo para quem chama.
revoke all on function seguranca.apolices_faturaveis(date) from public, anon;
grant execute on function seguranca.apolices_faturaveis(date) to authenticated, service_role;

-- Lista da tela (RLS vale: SECURITY INVOKER sobre as tabelas; a função auxiliar só filtra).
create or replace function public.faturas_do_mes(p_competencia date)
returns table (
  apolice_id uuid,
  cliente_id uuid,
  cliente_nome text,
  numero_apolice text,
  seguradora text,
  ramo text,
  corretores text,
  vencimento date,
  situacao text,
  enviada_em timestamptz,
  enviada_por text,
  origem text,
  email_assunto text,
  observacoes text
)
language sql
stable
set search_path = ''
as $$
  select a.id, c.id, c.nome, a.numero_apolice, s.nome, r.nome,
         (select string_agg(co.nome, ', ' order by co.nome)
            from public.cliente_corretores cc join public.corretores co on co.id = cc.corretor_id
           where cc.cliente_id = c.id),
         seguranca.vencimento_fatura(date_trunc('month', p_competencia)::date),
         coalesce(f.situacao, 'pendente'), f.enviada_em, p.nome, f.origem, f.email_assunto, f.observacoes
    from public.apolices a
    join public.clientes c on c.id = a.cliente_id
    join public.seguradoras s on s.id = a.seguradora_id
    join public.ramos r on r.id = a.ramo_id
    left join public.faturas f on f.apolice_id = a.id and f.competencia = date_trunc('month', p_competencia)::date
    left join public.perfis p on p.id = f.enviada_por
   where a.id in (select id from seguranca.apolices_faturaveis(date_trunc('month', p_competencia)::date))
   order by c.nome, r.nome, a.numero_apolice
$$;
revoke all on function public.faturas_do_mes(date) from public, anon;
grant execute on function public.faturas_do_mes(date) to authenticated;

-- Resumo (cartão do Início): faturas de uma competência.
create or replace function public.resumo_faturamento(p_competencia date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'competencia', date_trunc('month', p_competencia)::date,
    'total', count(*),
    'enviadas', count(*) filter (where situacao = 'enviada'),
    'sem_movimento', count(*) filter (where situacao = 'dispensada'),
    'faltam', count(*) filter (where situacao = 'pendente'))
  from public.faturas_do_mes(p_competencia)
$$;
revoke all on function public.resumo_faturamento(date) from public, anon;
grant execute on function public.resumo_faturamento(date) to authenticated;

-- Marcar à mão (uma ou várias apólices de uma vez).
create or replace function public.marcar_faturas(
  p_apolices uuid[],
  p_competencia date,
  p_situacao text,
  p_observacoes text default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comp date := date_trunc('month', p_competencia)::date;
  v_id uuid;
  v int := 0;
begin
  if auth.uid() is null then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_situacao not in ('pendente', 'enviada', 'dispensada') then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  foreach v_id in array coalesce(p_apolices, '{}') loop
    if not seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(v_id)) then
      raise exception 'Sem permissão.' using errcode = '42501';
    end if;
    if not exists (select 1 from seguranca.apolices_faturaveis(v_comp) a where a.id = v_id) then
      raise exception 'Essa apólice não fatura nesse mês.' using errcode = '22023';
    end if;
    insert into public.faturas (apolice_id, competencia, situacao, enviada_em, enviada_por, origem, observacoes)
    values (v_id, v_comp, p_situacao,
            case when p_situacao = 'pendente' then null else now() end,
            case when p_situacao = 'pendente' then null else auth.uid() end,
            'manual', nullif(trim(p_observacoes), ''))
    on conflict (apolice_id, competencia) do update
      set situacao = excluded.situacao,
          enviada_em = case when public.faturas.situacao = excluded.situacao then public.faturas.enviada_em else excluded.enviada_em end,
          enviada_por = case when public.faturas.situacao = excluded.situacao then public.faturas.enviada_por else excluded.enviada_por end,
          origem = case when public.faturas.situacao = excluded.situacao then public.faturas.origem else 'manual' end,
          email_assunto = case when excluded.situacao = 'pendente' then null else public.faturas.email_assunto end,
          observacoes = coalesce(excluded.observacoes, public.faturas.observacoes);
    v := v + 1;
  end loop;
  return v;
end;
$$;
revoke all on function public.marcar_faturas(uuid[], date, text, text) from public, anon;
grant execute on function public.marcar_faturas(uuid[], date, text, text) to authenticated;

-- Leitura dos e-mails ENVIADOS (rotina do Outlook, chave secreta): um e-mail de fatura enviado
-- por alguém da equipe ao cliente marca as faturas da competência anterior ao envio.
--  * números de apólice achados no e-mail têm prioridade (marca só essas);
--  * senão, marca as apólices faturáveis dos clientes cujo e-mail está entre os destinatários.
-- Nunca sobrescreve uma marcação que já existe (inclusive a desmarcação feita à mão).
create or replace function public.fatura_registrar_email(
  p_usuario uuid,
  p_destinatarios text[],
  p_numeros text[],
  p_enviado_em timestamptz,
  p_assunto text
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comp date := (date_trunc('month', (p_enviado_em at time zone 'America/Sao_Paulo')) - interval '1 month')::date;
  v_emails text[] := (select coalesce(array_agg(distinct lower(trim(e))), '{}') from unnest(coalesce(p_destinatarios, '{}')) e);
  v_alvo uuid[];
  v int;
begin
  with faturaveis as (select * from seguranca.apolices_faturaveis(v_comp)),
  por_numero as (
    select f.id from faturaveis f
     where cardinality(coalesce(p_numeros, '{}')) > 0
       and (seguranca.normalizar_numero(f.numero_apolice) = any (p_numeros)
            or seguranca.normalizar_numero(f.numero_proposta) = any (p_numeros))),
  clientes_email as (
    select c.id from public.clientes c where lower(trim(c.email)) = any (v_emails)
    union
    select k.cliente_id from public.contatos_cliente k
     where lower(trim(k.email)) = any (v_emails) or k.emails && v_emails)
  select coalesce(array_agg(id), '{}') into v_alvo
    from (select id from por_numero
          union all
          select f.id from faturaveis f
           where not exists (select 1 from por_numero)
             and f.cliente_id in (select id from clientes_email)) x;

  insert into public.faturas (apolice_id, competencia, situacao, enviada_em, enviada_por, origem, email_assunto)
  select a, v_comp, 'enviada', p_enviado_em, p_usuario, 'email', left(p_assunto, 300)
    from unnest(v_alvo) a
  on conflict (apolice_id, competencia) do nothing;
  get diagnostics v = row_count;
  return v;
end;
$$;
revoke all on function public.fatura_registrar_email(uuid, text[], text[], timestamptz, text) from public, anon, authenticated;
grant execute on function public.fatura_registrar_email(uuid, text[], text[], timestamptz, text) to service_role;

-- Leitura dos itens enviados do Outlook (delta próprio, separado da caixa de entrada).
alter table public.integracoes_outlook add column enviados_delta_link text;

-- Início: bloco Faturamento = faturas que vencem neste mês (competência = mês anterior).
create or replace function public.painel_faturamento()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.resumo_faturamento(
    (date_trunc('month', (now() at time zone 'America/Sao_Paulo')) - interval '1 month')::date)
$$;
revoke all on function public.painel_faturamento() from public, anon;
grant execute on function public.painel_faturamento() to authenticated;
