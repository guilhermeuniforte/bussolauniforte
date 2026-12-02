-- Módulo 3 (ajuste) — uma venda pode ter vários corretores (ex.: Uniforte + Guilherme + Francisco).
-- A divisão entre corretores fica em cada venda (apólice, Módulo 6).
-- A regra define só a comissão da seguradora e a parte do parceiro (Uniforte).
drop function public.regra_comissao_aplicavel(uuid, uuid, uuid);

alter table public.regras_comissao drop constraint regras_comissao_combinacao_unica;
drop index if exists public.regras_comissao_corretor_idx;
alter table public.regras_comissao drop column corretor_id;
alter table public.regras_comissao
  add constraint regras_comissao_combinacao_unica unique nulls not distinct (seguradora_id, ramo_id);

comment on table public.regras_comissao is
  'Regras de comissão. Vale a mais específica, campo a campo: seguradora + ramo > seguradora > ramo > padrão geral. A divisão entre corretores fica em cada venda.';

-- Regra que vale para um caso, campo a campo (cada percentual vem da regra mais específica que o define).
-- SECURITY INVOKER: respeita o RLS de quem chama.
create or replace function public.regra_comissao_aplicavel(p_seguradora_id uuid, p_ramo_id uuid)
returns table (
  percentual_comissao numeric,
  percentual_parceiro numeric,
  percentual_corretores numeric,
  parceiro_id uuid,
  regra_comissao_id uuid,
  regra_parceiro_id uuid
)
language sql
stable
set search_path = ''
as $$
  with candidatas as (
    select r.*,
      (case when r.seguradora_id is not null then 2 else 0 end)
      + (case when r.ramo_id is not null then 1 else 0 end) as peso
    from public.regras_comissao r
    where r.ativa
      and (r.seguradora_id is null or r.seguradora_id = p_seguradora_id)
      and (r.ramo_id is null or r.ramo_id = p_ramo_id)
  ),
  comissao as (
    select c.id, c.percentual_comissao from candidatas c
    where c.percentual_comissao is not null order by c.peso desc limit 1
  ),
  parceiro as (
    select c.id, c.percentual_parceiro, c.parceiro_id from candidatas c
    where c.percentual_parceiro is not null order by c.peso desc limit 1
  )
  select
    (select percentual_comissao from comissao),
    (select percentual_parceiro from parceiro),
    case when (select percentual_parceiro from parceiro) is null then null
         else 100 - (select percentual_parceiro from parceiro) end,
    coalesce((select parceiro_id from parceiro), (select id from public.parceiros where lower(nome) like 'uniforte%' limit 1)),
    (select id from comissao),
    (select id from parceiro);
$$;

revoke all on function public.regra_comissao_aplicavel(uuid, uuid) from public, anon;
grant execute on function public.regra_comissao_aplicavel(uuid, uuid) to authenticated;
