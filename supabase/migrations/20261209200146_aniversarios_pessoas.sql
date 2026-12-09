-- =====================================================================================
-- Módulo 24.1 — Incluir pessoas nos aniversários (D154)
-- * Pessoas avulsas (sócio, parceiro, funcionário de seguradora...), ligadas ou não a um cliente.
-- * Data de nascimento nos contatos dos clientes.
-- Entram na tela Aniversariantes, no card do Início e no resumo diário.
-- =====================================================================================

create table public.pessoas_aniversario (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  data_nascimento date not null check (data_nascimento >= '1900-01-01'),
  telefone text check (length(telefone) <= 30),
  email text check (length(email) <= 200),
  relacao text check (length(relacao) <= 120),
  cliente_id uuid references public.clientes (id) on delete set null,
  observacoes text check (length(observacoes) <= 500),
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.pessoas_aniversario is 'Pessoas incluídas à mão na lista de aniversários (não são clientes).';

alter table public.pessoas_aniversario enable row level security;
-- Todos os usuários ativos veem e editam (D02/12).
create policy "pessoas_aniversario: usuários leem" on public.pessoas_aniversario
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "pessoas_aniversario: usuários incluem" on public.pessoas_aniversario
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "pessoas_aniversario: usuários alteram" on public.pessoas_aniversario
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "pessoas_aniversario: usuários removem" on public.pessoas_aniversario
  for delete to authenticated using ((select seguranca.usuario_ativo()));

create trigger pessoas_aniversario_auditoria after insert or update or delete on public.pessoas_aniversario
  for each row execute function seguranca.registrar_auditoria();
create trigger pessoas_aniversario_atualizado_em before update on public.pessoas_aniversario
  for each row execute function seguranca.tocar_atualizado_em();

alter table public.contatos_cliente
  add column data_nascimento date check (data_nascimento >= '1900-01-01');

-- Aniversários de clientes, contatos dos clientes e pessoas incluídas. origem: cliente | contato | pessoa.
drop function if exists public.aniversariantes(date, date);
create or replace function public.aniversariantes(p_inicio date, p_fim date)
returns table (
  id uuid, tipo text, nome text, nome_fantasia text, data_original date, dia date, anos int,
  telefone text, email text, corretores text, origem text, vinculo text, cliente_id uuid
)
language sql
stable
set search_path = ''
as $$
  with anos as (
    select generate_series(extract(year from p_inicio)::int, extract(year from p_fim)::int) as a
  ),
  pessoas as (
    -- Clientes (PF nascimento, PJ fundação)
    select c.id, c.tipo, c.nome, c.nome_fantasia, c.data_nascimento as data, 'cliente'::text as origem,
           null::text as vinculo, c.id as cliente_id, k.telefones[1] as telefone, k.emails[1] as email
      from public.clientes c
      left join lateral (
        select k.telefones, k.emails from public.contatos_cliente k
         where k.cliente_id = c.id order by k.principal desc, k.criado_em limit 1
      ) k on true
     where c.data_nascimento is not null and c.status <> 'inativo'
    union all
    -- Contatos dos clientes
    select k.id, 'pf', k.nome, null, k.data_nascimento, 'contato',
           concat_ws(' · ', nullif(k.cargo, ''), coalesce(c.nome_fantasia, c.nome)), c.id, k.telefones[1], k.emails[1]
      from public.contatos_cliente k join public.clientes c on c.id = k.cliente_id
     where k.data_nascimento is not null and c.status <> 'inativo'
    union all
    -- Pessoas incluídas à mão
    select p.id, 'pf', p.nome, null, p.data_nascimento, 'pessoa',
           concat_ws(' · ', nullif(p.relacao, ''), coalesce(c.nome_fantasia, c.nome)),
           p.cliente_id, p.telefone, p.email
      from public.pessoas_aniversario p left join public.clientes c on c.id = p.cliente_id
  ),
  ocorrencias as (
    select pe.*,
           case when extract(month from pe.data) = 2 and extract(day from pe.data) = 29
                     and not (anos.a % 4 = 0 and (anos.a % 100 <> 0 or anos.a % 400 = 0))
                then make_date(anos.a, 2, 28)
                else make_date(anos.a, extract(month from pe.data)::int, extract(day from pe.data)::int)
           end as dia,
           anos.a - extract(year from pe.data)::int as anos
      from pessoas pe, anos
     where p_fim >= p_inicio and p_fim - p_inicio <= 400
  )
  select o.id, o.tipo, o.nome, o.nome_fantasia, o.data, o.dia, o.anos, o.telefone, o.email,
         (select string_agg(r.nome, ', ' order by r.nome)
            from public.cliente_corretores cc join public.corretores r on r.id = cc.corretor_id
           where cc.cliente_id = o.cliente_id),
         o.origem, o.vinculo, o.cliente_id
    from ocorrencias o
   where o.dia between p_inicio and p_fim and o.anos >= 0
   order by o.dia, lower(o.nome);
$$;
revoke all on function public.aniversariantes(date, date) from public, anon;
grant execute on function public.aniversariantes(date, date) to authenticated, service_role;

-- Card do Início conta todos (clientes, contatos e pessoas) dos próximos 7 dias.
create or replace function public.painel_areas()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  mes as (select date_trunc('month', d)::date as ini,
                 (date_trunc('month', d) + interval '1 month - 1 day')::date as fim from hoje),
  eu as (select auth.uid() as id)
  select jsonb_build_object(
    'dia', jsonb_build_object(
      'compromissos_hoje', (select count(*) from public.compromissos c, eu, hoje
                             where not c.cancelado
                               and (c.dono_id = eu.id or exists (select 1 from public.compromisso_participantes p
                                                                  where p.compromisso_id = c.id and p.usuario_id = eu.id))
                               and (c.inicio at time zone 'America/Sao_Paulo')::date <= hoje.d
                               and (c.fim at time zone 'America/Sao_Paulo')::date >= hoje.d),
      'tarefas_hoje', (select count(*) from public.tarefas t, eu, hoje
                        where t.responsavel_id = eu.id and t.status in ('aberta', 'em_andamento') and t.prazo = hoje.d),
      'tarefas_atrasadas', (select count(*) from public.tarefas t, eu, hoje
                             where t.responsavel_id = eu.id and t.status in ('aberta', 'em_andamento') and t.prazo < hoje.d),
      'oportunidades', (select count(*) from public.oportunidades o, eu
                         where o.corretor_id = eu.id and o.etapa not in ('ganha', 'perdida'))),
    'clientes', jsonb_build_object(
      'ativos', (select count(*) from public.clientes where status = 'ativo'),
      'aniversariantes', (select count(*) from hoje, public.aniversariantes(hoje.d, hoje.d + 6)),
      'sem_responsavel', (select count(*) from public.clientes where corretor_responsavel_id is null and status <> 'inativo')),
    'vendas', jsonb_build_object(
      'renovacoes_30d', (select count(*) from public.renovacoes r join public.apolices a on a.id = r.apolice_id, hoje
                          where r.etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada')
                            and a.fim_vigencia between hoje.d - 15 and hoje.d + 30),
      'paradas', (select count(*) from public.oportunidades
                   where etapa not in ('ganha', 'perdida') and atualizado_em < now() - interval '7 days'),
      'abertas', (select count(*) from public.oportunidades where etapa not in ('ganha', 'perdida'))),
    'seguros', jsonb_build_object(
      'vigentes', (select count(*) from public.apolices a, hoje
                    where a.cancelada_em is null and a.inicio_vigencia <= hoje.d and a.fim_vigencia >= hoje.d),
      'sinistros_andamento', (select count(*) from public.sinistros where etapa not in ('indenizado', 'negado', 'encerrado')),
      'sinistros_documentacao', (select count(*) from public.sinistros where etapa in ('comunicado', 'documentacao'))),
    'credito', jsonb_build_object(
      'em_andamento', (select count(*) from public.operacoes_financeiras
                        where etapa in ('simulacao', 'documentacao', 'em_analise', 'aprovada')),
      'contratadas_mes', (select count(*) from public.operacoes_financeiras o, mes
                           where o.data_contratacao between mes.ini and mes.fim),
      'carta_mes', (select coalesce(sum(coalesce(o.valor_carta, o.valor_liberado, o.valor_solicitado)), 0)
                      from public.operacoes_financeiras o, mes
                     where o.data_contratacao between mes.ini and mes.fim)),
    'gestao', jsonb_build_object(
      'comissao_mes', (select coalesce(sum(valor_corretora), 0) from public.comissoes c, mes
                        where c.competencia = mes.ini and c.status <> 'cancelada')
                    + (select coalesce(sum(valor_corretora), 0) from public.comissoes_credito c, mes
                        where c.competencia = mes.ini and c.status <> 'cancelada'),
      'a_conferir', (select count(*) from public.comissoes c, mes
                      where (c.status = 'prevista' and c.competencia < mes.ini) or c.status = 'divergente')
                  + (select count(*) from public.comissoes_credito c, mes
                      where (c.status = 'prevista' and c.competencia < mes.ini) or c.status = 'divergente'),
      'parcelas_atrasadas', (select count(*) from public.parcelas where status = 'atrasada'))
  );
$$;
