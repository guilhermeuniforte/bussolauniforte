-- Módulo 42 — Produtos Financeiros: só consórcios (15/12/2026, D179).
-- Cota ganha a próxima assembleia e o lance ofertado (contemplação), o painel dos consórcios e a
-- análise das comissões recebidas por corretor. As tabelas de crédito ficam (sem uso na tela).

alter table public.operacoes_financeiras
  add column proxima_assembleia date,
  add column lance_percentual numeric(5, 2) check (lance_percentual between 0 and 100);
comment on column public.operacoes_financeiras.proxima_assembleia is 'Consórcio: data da próxima assembleia.';
comment on column public.operacoes_financeiras.lance_percentual is 'Consórcio: lance ofertado (% da carta).';

create or replace function public.salvar_operacao(p_id uuid, p_dados jsonb, p_corretores jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform seguranca.validar_divisao_operacao(coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0), p_corretores);

  if p_id is null then
    insert into public.operacoes_financeiras (
      cliente_id, produto_id, etapa, valor_carta, valor_solicitado, valor_liberado, prazo_meses, valor_parcela, taxa,
      grupo, cota, numero_contrato, data_contratacao, data_liberacao, bem_id, garantia, base_comissao,
      percentual_comissao, meses_comissao, recebimento, percentual_parceiro, motivo, observacoes,
      proxima_assembleia, lance_percentual)
    select (p_dados ->> 'cliente_id')::uuid, (p_dados ->> 'produto_id')::uuid, coalesce(p_dados ->> 'etapa', 'simulacao'),
           (p_dados ->> 'valor_carta')::numeric, (p_dados ->> 'valor_solicitado')::numeric, (p_dados ->> 'valor_liberado')::numeric,
           (p_dados ->> 'prazo_meses')::int, (p_dados ->> 'valor_parcela')::numeric, (p_dados ->> 'taxa')::numeric,
           p_dados ->> 'grupo', p_dados ->> 'cota', p_dados ->> 'numero_contrato',
           (p_dados ->> 'data_contratacao')::date, (p_dados ->> 'data_liberacao')::date, (p_dados ->> 'bem_id')::uuid,
           p_dados ->> 'garantia', p_dados ->> 'base_comissao', (p_dados ->> 'percentual_comissao')::numeric,
           coalesce((p_dados ->> 'meses_comissao')::int, 1), coalesce(p_dados ->> 'recebimento', 'via_uniforte'),
           coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0), p_dados ->> 'motivo', p_dados ->> 'observacoes',
           (p_dados ->> 'proxima_assembleia')::date, (p_dados ->> 'lance_percentual')::numeric
    returning id into v_id;
  else
    update public.operacoes_financeiras set
      produto_id = (p_dados ->> 'produto_id')::uuid,
      etapa = coalesce(p_dados ->> 'etapa', etapa),
      valor_carta = (p_dados ->> 'valor_carta')::numeric,
      valor_solicitado = (p_dados ->> 'valor_solicitado')::numeric,
      valor_liberado = (p_dados ->> 'valor_liberado')::numeric,
      prazo_meses = (p_dados ->> 'prazo_meses')::int,
      valor_parcela = (p_dados ->> 'valor_parcela')::numeric,
      taxa = (p_dados ->> 'taxa')::numeric,
      grupo = p_dados ->> 'grupo', cota = p_dados ->> 'cota', numero_contrato = p_dados ->> 'numero_contrato',
      data_contratacao = (p_dados ->> 'data_contratacao')::date,
      data_liberacao = (p_dados ->> 'data_liberacao')::date,
      bem_id = (p_dados ->> 'bem_id')::uuid, garantia = p_dados ->> 'garantia',
      base_comissao = p_dados ->> 'base_comissao',
      percentual_comissao = (p_dados ->> 'percentual_comissao')::numeric,
      meses_comissao = coalesce((p_dados ->> 'meses_comissao')::int, 1),
      recebimento = coalesce(p_dados ->> 'recebimento', recebimento),
      percentual_parceiro = coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0),
      motivo = p_dados ->> 'motivo', observacoes = p_dados ->> 'observacoes',
      proxima_assembleia = (p_dados ->> 'proxima_assembleia')::date,
      lance_percentual = (p_dados ->> 'lance_percentual')::numeric
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Operação não encontrada ou sem permissão.' using errcode = '42501';
    end if;
  end if;

  delete from public.operacao_corretores
   where operacao_id = v_id
     and corretor_id not in (select (c ->> 'corretor_id')::uuid from jsonb_array_elements(p_corretores) c);
  insert into public.operacao_corretores (operacao_id, corretor_id, percentual)
  select v_id, (c ->> 'corretor_id')::uuid, (c ->> 'percentual')::numeric from jsonb_array_elements(p_corretores) c
  on conflict (operacao_id, corretor_id) do update set percentual = excluded.percentual;
  return v_id;
end;
$$;
revoke all on function public.salvar_operacao(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_operacao(uuid, jsonb, jsonb) to authenticated;

-- Cotas mais próximas da contemplação: com assembleia marcada primeiro (a mais próxima, o maior
-- lance), depois pela parte do prazo já cumprida.
create or replace function public.consorcios_contemplacao(p_limite int default 10)
returns table (id uuid, cliente_id uuid, cliente_nome text, produto text, instituicao text, grupo text, cota text,
               numero_contrato text, valor_carta numeric, data_contratacao date, prazo_meses int, meses_pagos int,
               percentual_prazo numeric, proxima_assembleia date, lance_percentual numeric)
language sql
stable
set search_path = ''
as $$
  with b as (
    select o.id, c.id cliente_id, c.nome cliente_nome, p.nome produto, i.nome instituicao, o.grupo, o.cota,
           o.numero_contrato, o.valor_carta, o.data_contratacao, o.prazo_meses,
           case when o.data_contratacao is null then null
                else greatest(0, (extract(year from age(current_date, o.data_contratacao)) * 12
                                  + extract(month from age(current_date, o.data_contratacao)))::int) end meses_pagos,
           o.proxima_assembleia, o.lance_percentual
      from public.operacoes_financeiras o
      join public.clientes c on c.id = o.cliente_id
      join public.produtos_financeiros p on p.id = o.produto_id
      join public.instituicoes_financeiras i on i.id = p.instituicao_id
     where p.modalidade = 'consorcio' and o.etapa = 'contratada'
  )
  select b.id, b.cliente_id, b.cliente_nome, b.produto, b.instituicao, b.grupo, b.cota, b.numero_contrato, b.valor_carta,
         b.data_contratacao, b.prazo_meses, b.meses_pagos,
         case when b.prazo_meses > 0 and b.meses_pagos is not null
              then least(100, round(b.meses_pagos * 100.0 / b.prazo_meses, 1)) end,
         b.proxima_assembleia, b.lance_percentual
    from b
   order by (b.proxima_assembleia is not null and b.proxima_assembleia >= current_date) desc,
            b.proxima_assembleia nulls last, b.lance_percentual desc nulls last,
            case when b.prazo_meses > 0 then b.meses_pagos * 1.0 / b.prazo_meses end desc nulls last,
            b.cliente_nome
   limit least(greatest(p_limite, 1), 50);
$$;
revoke all on function public.consorcios_contemplacao(int) from public, anon;
grant execute on function public.consorcios_contemplacao(int) to authenticated;

-- Painel dos consórcios no mês: cotas fechadas (quantidade e valor das cartas) e comissão.
create or replace function public.painel_consorcios(p_mes date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with mes as (select date_trunc('month', p_mes)::date m),
  cotas as (
    select o.* from public.operacoes_financeiras o
      join public.produtos_financeiros p on p.id = o.produto_id
     where p.modalidade = 'consorcio'
  ),
  com as (
    select k.* from public.comissoes_credito k join cotas o on o.id = k.operacao_id
  )
  select jsonb_build_object(
    'cotas_mes', (select count(*) from cotas, mes where cotas.data_contratacao >= mes.m
                    and cotas.data_contratacao < (mes.m + interval '1 month') and cotas.etapa not in ('recusada', 'cancelada')),
    'valor_mes', (select coalesce(sum(cotas.valor_carta), 0) from cotas, mes where cotas.data_contratacao >= mes.m
                    and cotas.data_contratacao < (mes.m + interval '1 month') and cotas.etapa not in ('recusada', 'cancelada')),
    'comissao_prevista', (select coalesce(sum(com.valor_corretora), 0) from com, mes where com.competencia = mes.m and com.status <> 'cancelada'),
    'comissao_recebida', (select coalesce(sum(com.valor_recebido), 0) from com, mes
                            where com.status in ('recebida', 'divergente')
                              and coalesce(date_trunc('month', com.data_recebimento)::date, com.competencia) = mes.m),
    'cotas_ativas', (select count(*) from cotas where cotas.etapa in ('contratada', 'contemplada', 'liberada')),
    'comissao_atrasada', (select count(*) from com, mes where com.competencia < mes.m and com.status = 'prevista'));
$$;
revoke all on function public.painel_consorcios(date) from public, anon;
grant execute on function public.painel_consorcios(date) to authenticated;

-- Comissões dos consórcios num período: recebido por mês, por instituição e por corretor, a
-- parte do parceiro (Uniforte), o previsto × recebido e o que está em atraso.
create or replace function public.comissoes_consorcio_analise(p_de date, p_ate date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with com as (
    select k.*, i.nome instituicao, coalesce(date_trunc('month', k.data_recebimento)::date, k.competencia) mes_recebido
      from public.comissoes_credito k
      join public.operacoes_financeiras o on o.id = k.operacao_id
      join public.produtos_financeiros p on p.id = o.produto_id
      join public.instituicoes_financeiras i on i.id = p.instituicao_id
     where p.modalidade = 'consorcio' and k.status <> 'cancelada'
  ),
  rec as (
    select * from com where com.status in ('recebida', 'divergente')
       and com.mes_recebido between date_trunc('month', p_de)::date and date_trunc('month', p_ate)::date
  ),
  prev as (
    select * from com where com.competencia between date_trunc('month', p_de)::date and date_trunc('month', p_ate)::date
  )
  select jsonb_build_object(
    'recebido', (select coalesce(sum(valor_recebido), 0) from rec),
    'previsto', (select coalesce(sum(valor_corretora), 0) from prev),
    'recebido_do_previsto', (select coalesce(sum(valor_recebido), 0) from prev where status in ('recebida', 'divergente')),
    'parceiro', (select coalesce(sum(valor_parceiro), 0) from rec),
    'atrasadas', (select count(*) from com where status = 'prevista' and competencia < date_trunc('month', current_date)::date),
    'valor_atrasado', (select coalesce(sum(valor_corretora), 0) from com where status = 'prevista' and competencia < date_trunc('month', current_date)::date),
    'por_mes', (select coalesce(jsonb_agg(jsonb_build_object('mes', m, 'valor', v) order by m), '[]'::jsonb)
                  from (select mes_recebido m, sum(valor_recebido) v from rec group by 1) x),
    'por_instituicao', (select coalesce(jsonb_agg(jsonb_build_object('instituicao', n, 'valor', v) order by v desc), '[]'::jsonb)
                          from (select instituicao n, sum(valor_recebido) v from rec group by 1) x),
    'por_corretor', (select coalesce(jsonb_agg(jsonb_build_object('corretor', n, 'valor', v, 'comissoes', q) order by v desc), '[]'::jsonb)
                       from (select pf.nome n, sum(cc.valor) v, count(distinct cc.comissao_id) q
                               from rec join public.comissao_credito_corretores cc on cc.comissao_id = rec.id
                               join public.perfis pf on pf.id = cc.corretor_id group by 1) x));
$$;
revoke all on function public.comissoes_consorcio_analise(date, date) from public, anon;
grant execute on function public.comissoes_consorcio_analise(date, date) to authenticated;
