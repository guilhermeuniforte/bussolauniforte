-- Ajustes de 15/12/2026 (D170): oportunidade com até 3 corretores e apólices em ordem alfabética.
-- (Corretor 1 = o responsável de antes; Corretor 2 e 3 opcionais). O funil mostra os três e o
-- filtro por corretor acha a oportunidade em qualquer um deles.
alter table public.oportunidades
  add column corretor2_id uuid references public.perfis (id) on delete set null,
  add column corretor3_id uuid references public.perfis (id) on delete set null,
  add constraint oportunidades_corretores_distintos check (
    corretor2_id is distinct from corretor_id and corretor3_id is distinct from corretor_id
    and (corretor3_id is null or corretor3_id is distinct from corretor2_id));
create index oportunidades_corretor2_idx on public.oportunidades (corretor2_id) where corretor2_id is not null;
create index oportunidades_corretor3_idx on public.oportunidades (corretor3_id) where corretor3_id is not null;

create or replace function public.buscar_funil(
  p_corretor uuid default null,
  p_ramo uuid default null,
  p_tipo text default null,            -- seguro_novo | venda_cruzada | endosso | renovacao
  p_incluir_renovacoes boolean default true,
  p_concluidas_desde date default null, -- ganhas/perdidas a partir desta data (padrão: 60 dias)
  p_cliente uuid default null
)
returns table (
  id uuid, origem text, tipo text, etapa text, cliente_id uuid, cliente_nome text, cliente_status text,
  corretores jsonb, ramo text, ramo_id uuid, titulo text, valor numeric, probabilidade int, data_prevista date,
  proximo_contato date, motivo_perda text, cotacoes int, apolice_id uuid, criado_em timestamptz, concluida_em timestamptz
)
language sql
stable
set search_path = ''
as $$
  with corte as (select coalesce(p_concluidas_desde, (now() at time zone 'America/Sao_Paulo')::date - 60) as d)
  select o.id, 'oportunidade', o.tipo, o.etapa, c.id, c.nome, c.status,
         (select jsonb_agg(jsonb_build_object('id', pp.id, 'nome', pp.nome) order by x.n)
            from unnest(array[o.corretor_id, o.corretor2_id, o.corretor3_id]) with ordinality x(cid, n)
            join public.perfis pp on pp.id = x.cid), r.nome, o.ramo_id, o.titulo,
         o.valor_estimado, o.probabilidade, o.data_prevista, o.proximo_contato, o.motivo_perda,
         (select count(*)::int from public.cotacoes k where k.oportunidade_id = o.id), o.apolice_id, o.criado_em, o.concluida_em
    from public.oportunidades o
    join public.clientes c on c.id = o.cliente_id
    left join public.ramos r on r.id = o.ramo_id, corte
   where (p_corretor is null or p_corretor in (o.corretor_id, o.corretor2_id, o.corretor3_id))
     and (p_ramo is null or o.ramo_id = p_ramo)
     and (p_tipo is null or o.tipo = p_tipo)
     and (p_cliente is null or o.cliente_id = p_cliente)
     and (o.etapa not in ('ganha', 'perdida') or o.concluida_em >= corte.d)
  union all
  select rn.id, 'renovacao', 'renovacao',
         case rn.etapa when 'a_iniciar' then 'lead' when 'em_cotacao' then 'cotacao'
                       when 'proposta_enviada' then 'proposta_enviada' when 'renovada' then 'ganha' else 'perdida' end,
         c.id, c.nome, c.status,
         coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome) order by p.nome)
                     from public.renovacao_responsaveis rr join public.perfis p on p.id = rr.corretor_id
                    where rr.renovacao_id = rn.id), '[]'::jsonb),
         r.nome, a.ramo_id, 'Renovação ' || coalesce(a.numero_apolice, ''), a.premio_total, null::int, rn.data_vencimento,
         null::date, rn.motivo_perda,
         (select count(*)::int from public.cotacoes k where k.renovacao_id = rn.id), rn.nova_apolice_id, rn.criado_em, rn.concluida_em
    from public.renovacoes rn
    join public.apolices a on a.id = rn.apolice_id
    join public.clientes c on c.id = a.cliente_id
    join public.ramos r on r.id = a.ramo_id, corte
   where p_incluir_renovacoes and (p_tipo is null or p_tipo = 'renovacao')
     and (p_corretor is null or exists (select 1 from public.renovacao_responsaveis rr where rr.renovacao_id = rn.id and rr.corretor_id = p_corretor))
     and (p_ramo is null or a.ramo_id = p_ramo)
     and (p_cliente is null or a.cliente_id = p_cliente)
     and (rn.etapa not in ('renovada', 'perdida', 'nao_renovar') or rn.concluida_em >= corte.d)
   order by 19 desc
   limit 800;
$$;
revoke all on function public.buscar_funil(uuid, uuid, text, boolean, date, uuid) from public, anon;
grant execute on function public.buscar_funil(uuid, uuid, text, boolean, date, uuid) to authenticated;

-- Apólices em ordem alfabética do cliente (15/12/2026, D170).
create or replace function public.buscar_apolices(
  p_termo text default null,
  p_situacao text default null,
  p_seguradora uuid default null,
  p_ramo uuid default null,
  p_corretor uuid default null,
  p_vencimento text default null,
  p_cliente uuid default null,
  p_limite int default 50,
  p_deslocamento int default 0
)
returns table (
  id uuid, cliente_id uuid, cliente_nome text, seguradora text, ramo text, produto text, numero_apolice text,
  numero_proposta text, tipo text, inicio_vigencia date, fim_vigencia date, premio_total numeric,
  comissao_total numeric, situacao text, corretores text, total bigint
)
language sql
stable
set search_path = ''
as $$
  with termo as (
    select nullif(lower(trim(coalesce(p_termo, ''))), '') as t,
           nullif(upper(regexp_replace(coalesce(p_termo, ''), '[^0-9A-Za-z]', '', 'g')), '') as alfa
  ),
  base as (
    select a.*, public.situacao(a) as sit, c.nome as cliente_nome, s.nome as seguradora_nome, r.nome as ramo_nome,
           p.nome as produto_nome
    from public.apolices a
    join public.clientes c on c.id = a.cliente_id
    join public.seguradoras s on s.id = a.seguradora_id
    join public.ramos r on r.id = a.ramo_id
    left join public.produtos p on p.id = a.produto_id, termo
    where (p_seguradora is null or a.seguradora_id = p_seguradora)
      and (p_ramo is null or a.ramo_id = p_ramo)
      and (p_cliente is null or a.cliente_id = p_cliente)
      and (p_corretor is null or exists (select 1 from public.apolice_corretores ac where ac.apolice_id = a.id and ac.corretor_id = p_corretor))
      and (p_vencimento is null
           or (p_vencimento = 'proximos30' and a.fim_vigencia between current_date and current_date + 30 and a.cancelada_em is null)
           or (p_vencimento = 'proximos60' and a.fim_vigencia between current_date and current_date + 60 and a.cancelada_em is null)
           or (p_vencimento = 'vencidas' and a.fim_vigencia < current_date and a.cancelada_em is null))
      and (termo.t is null
           or lower(coalesce(a.numero_apolice, '')) like '%' || termo.t || '%'
           or lower(coalesce(a.numero_proposta, '')) like '%' || termo.t || '%'
           or lower(c.nome) like '%' || termo.t || '%'
           or (length(termo.alfa) >= 3 and exists (
                 select 1 from public.itens_apolice i join public.bens b on b.id = i.bem_id
                 where i.apolice_id = a.id and b.placa like '%' || termo.alfa || '%')))
  )
  select b.id, b.cliente_id, b.cliente_nome, b.seguradora_nome, b.ramo_nome, b.produto_nome, b.numero_apolice,
         b.numero_proposta, b.tipo, b.inicio_vigencia, b.fim_vigencia, b.premio_total, b.comissao_total, b.sit,
         (select string_agg(pf.nome, ', ' order by ac.percentual desc) from public.apolice_corretores ac
            join public.perfis pf on pf.id = ac.corretor_id where ac.apolice_id = b.id),
         count(*) over ()
  from base b
  where p_situacao is null or b.sit = p_situacao
  order by lower(b.cliente_nome), b.fim_vigencia desc
  limit least(greatest(p_limite, 1), 200) offset greatest(p_deslocamento, 0);
$$;
revoke all on function public.buscar_apolices(text, text, uuid, uuid, uuid, text, uuid, int, int) from public, anon;
grant execute on function public.buscar_apolices(text, text, uuid, uuid, uuid, text, uuid, int, int) to authenticated;
