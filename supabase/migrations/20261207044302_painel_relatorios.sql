-- Módulo 12 — painel do Início ("meu dia"), relatórios e Modo TV.
-- Tudo roda com a sessão do usuário (security invoker): o RLS continua valendo.

-- Resumo do dia de quem está logado.
create or replace function public.painel_inicio()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  eu as (select auth.uid() as id),
  minhas_tarefas as (
    select t.id, t.titulo, t.prazo, t.hora, t.prioridade, c.nome as cliente
      from public.tarefas t
      left join public.clientes c on c.id = t.cliente_id, eu, hoje
     where t.responsavel_id = eu.id and t.status in ('aberta', 'em_andamento')
       and t.prazo is not null and t.prazo <= hoje.d
  ),
  meus_compromissos as (
    select c.id, c.titulo, c.inicio, c.fim, c.dia_inteiro, c.tipo, c.local
      from public.compromissos c, eu, hoje
     where not c.cancelado
       and (c.dono_id = eu.id or exists (select 1 from public.compromisso_participantes p
                                          where p.compromisso_id = c.id and p.usuario_id = eu.id))
       and (c.inicio at time zone 'America/Sao_Paulo')::date <= hoje.d
       and (c.fim at time zone 'America/Sao_Paulo')::date >= hoje.d
  ),
  renov as (
    select r.id, a.fim_vigencia, cl.nome as cliente, rm.nome as ramo, r.etapa
      from public.renovacoes r
      join public.apolices a on a.id = r.apolice_id
      join public.clientes cl on cl.id = a.cliente_id
      join public.ramos rm on rm.id = a.ramo_id, eu, hoje
     where r.etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada')
       and a.fim_vigencia between hoje.d - 15 and hoje.d + 30
       and (exists (select 1 from public.renovacao_responsaveis rr where rr.renovacao_id = r.id and rr.corretor_id = eu.id)
            or not exists (select 1 from public.renovacao_responsaveis rr where rr.renovacao_id = r.id))
  )
  select jsonb_build_object(
    'tarefas_atrasadas', (select count(*) from minhas_tarefas, hoje where prazo < hoje.d),
    'tarefas_hoje', (select count(*) from minhas_tarefas, hoje where prazo = hoje.d),
    'tarefas', coalesce((select jsonb_agg(to_jsonb(t) order by t.prazo, t.hora nulls last)
                           from (select * from minhas_tarefas order by prazo, hora nulls last limit 6) t), '[]'::jsonb),
    'compromissos', coalesce((select jsonb_agg(to_jsonb(c) order by c.dia_inteiro desc, c.inicio)
                                from (select * from meus_compromissos order by inicio limit 8) c), '[]'::jsonb),
    'renovacoes_30d', (select count(*) from renov),
    'renovacoes', coalesce((select jsonb_agg(to_jsonb(r) order by r.fim_vigencia)
                              from (select * from renov order by fim_vigencia limit 5) r), '[]'::jsonb),
    'parcelas_atrasadas', (select count(*) from public.parcelas where status = 'atrasada'),
    'valor_atrasado', (select coalesce(sum(valor), 0) from public.parcelas where status = 'atrasada'),
    'sinistros_abertos', (select count(*) from public.sinistros s, eu
                           where s.responsavel_id = eu.id and s.etapa not in ('indenizado', 'negado', 'encerrado')),
    'oportunidades_abertas', (select count(*) from public.oportunidades o, eu
                               where o.corretor_id = eu.id and o.etapa not in ('ganha', 'perdida')),
    'comissao_mes', public.valor_indicador('comissao_prevista', (select id from eu),
                      date_trunc('month', (select d from hoje))::date,
                      (date_trunc('month', (select d from hoje)) + interval '1 month - 1 day')::date)
  );
$$;
revoke all on function public.painel_inicio() from public, anon;
grant execute on function public.painel_inicio() to authenticated;

-- =====================================================================================
-- Relatórios. p_base:
--   producao   → apólices com início de vigência no período (novas e renovações)
--   carteira   → apólices vigentes na data final do período
--   comissoes  → comissões (seguros e crédito) com competência no período: previsto × recebido
-- p_agrupar: mes, ramo, seguradora, corretor, tipo (novo × renovação).
-- valor_a / valor_b: produção e carteira = prêmio líquido / comissão da corretora;
--                    comissões = previsto (parte da corretora) / recebido.
-- Com p_corretor, os valores seguem a divisão da apólice (a parte daquele corretor).
-- =====================================================================================
create or replace function public.relatorio(
  p_base text, p_inicio date, p_fim date, p_agrupar text default 'mes', p_corretor uuid default null
)
returns table (chave text, rotulo text, quantidade bigint, valor_a numeric, valor_b numeric)
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_base not in ('producao', 'carteira', 'comissoes') then
    raise exception 'Relatório inválido.' using errcode = '22023';
  end if;
  if p_agrupar not in ('mes', 'ramo', 'seguradora', 'corretor', 'tipo') then
    raise exception 'Agrupamento inválido.' using errcode = '22023';
  end if;
  if p_fim < p_inicio or p_fim - p_inicio > 1830 then
    raise exception 'Período inválido (até 5 anos).' using errcode = '22023';
  end if;

  if p_base in ('producao', 'carteira') then
    return query
    with base as (
      select a.id, a.inicio_vigencia, a.ramo_id, a.seguradora_id, a.apolice_anterior_id,
             a.premio_liquido, a.comissao_total * (1 - a.percentual_parceiro / 100) as comissao_corretora,
             ac.corretor_id,
             ac.percentual / nullif(sum(ac.percentual) over (partition by a.id), 0) as parte
        from public.apolices a
        join public.apolice_corretores ac on ac.apolice_id = a.id
       where a.cancelada_em is null
         and case when p_base = 'producao' then a.inicio_vigencia between p_inicio and p_fim
                  else a.inicio_vigencia <= p_fim and a.fim_vigencia >= p_fim end
    ),
    filtrada as (
      -- Sem filtro de corretor: uma linha por apólice (valor inteiro), exceto no agrupamento por corretor.
      select b.*, case when p_corretor is not null or p_agrupar = 'corretor' then b.parte else 1 end as fator
        from base b
       where (p_corretor is null or b.corretor_id = p_corretor)
         and (p_corretor is not null or p_agrupar = 'corretor'
              or b.corretor_id = (select min(x.corretor_id::text)::uuid from public.apolice_corretores x where x.apolice_id = b.id))
    )
    select g.chave, g.rotulo, count(distinct f.id), round(sum(f.premio_liquido * f.fator), 2),
           round(sum(f.comissao_corretora * f.fator), 2)
      from filtrada f
      cross join lateral (
        select case p_agrupar
                 when 'mes' then to_char(f.inicio_vigencia, 'YYYY-MM')
                 when 'ramo' then f.ramo_id::text
                 when 'seguradora' then f.seguradora_id::text
                 when 'corretor' then f.corretor_id::text
                 else case when f.apolice_anterior_id is null then 'novo' else 'renovacao' end end as chave,
               case p_agrupar
                 when 'mes' then to_char(f.inicio_vigencia, 'MM/YYYY')
                 when 'ramo' then (select r.nome from public.ramos r where r.id = f.ramo_id)
                 when 'seguradora' then (select s.nome from public.seguradoras s where s.id = f.seguradora_id)
                 when 'corretor' then (select p.nome from public.perfis p where p.id = f.corretor_id)
                 else case when f.apolice_anterior_id is null then 'Negócio novo' else 'Renovação' end end as rotulo
      ) g
     group by g.chave, g.rotulo
     order by case when p_agrupar = 'mes' then g.chave end, 4 desc nulls last;
    return;
  end if;

  -- Comissões (seguros + crédito), parte da corretora ou do corretor.
  return query
  with linhas as (
    select k.competencia, a.ramo_id, a.seguradora_id, a.apolice_anterior_id, cc.corretor_id,
           cc.valor as previsto,
           case when k.valor_recebido is null then 0
                else cc.valor * k.valor_recebido / nullif(k.valor_corretora, 0) end as recebido,
           k.id
      from public.comissoes k
      join public.apolices a on a.id = k.apolice_id
      join public.comissao_corretores cc on cc.comissao_id = k.id
     where k.status <> 'cancelada' and k.competencia between date_trunc('month', p_inicio)::date and p_fim
    union all
    select k.competencia, null, null, null, cc.corretor_id, cc.valor,
           case when k.valor_recebido is null then 0
                else cc.valor * k.valor_recebido / nullif(k.valor_corretora, 0) end,
           k.id
      from public.comissoes_credito k
      join public.comissao_credito_corretores cc on cc.comissao_id = k.id
     where k.status <> 'cancelada' and k.competencia between date_trunc('month', p_inicio)::date and p_fim
  )
  select g.chave, g.rotulo, count(distinct l.id), round(sum(l.previsto), 2), round(sum(l.recebido), 2)
    from linhas l
    cross join lateral (
      select case p_agrupar
               when 'mes' then to_char(l.competencia, 'YYYY-MM')
               when 'ramo' then coalesce(l.ramo_id::text, 'credito')
               when 'seguradora' then coalesce(l.seguradora_id::text, 'credito')
               when 'corretor' then l.corretor_id::text
               else case when l.ramo_id is null then 'credito' when l.apolice_anterior_id is null then 'novo' else 'renovacao' end end as chave,
             case p_agrupar
               when 'mes' then to_char(l.competencia, 'MM/YYYY')
               when 'ramo' then coalesce((select r.nome from public.ramos r where r.id = l.ramo_id), 'Crédito e consórcio')
               when 'seguradora' then coalesce((select s.nome from public.seguradoras s where s.id = l.seguradora_id), 'Crédito e consórcio')
               when 'corretor' then (select p.nome from public.perfis p where p.id = l.corretor_id)
               else case when l.ramo_id is null then 'Crédito e consórcio' when l.apolice_anterior_id is null then 'Negócio novo' else 'Renovação' end end as rotulo
    ) g
   where p_corretor is null or l.corretor_id = p_corretor
   group by g.chave, g.rotulo
   order by case when p_agrupar = 'mes' then g.chave end, 4 desc nulls last;
end;
$$;
revoke all on function public.relatorio(text, date, date, text, uuid) from public, anon;
grant execute on function public.relatorio(text, date, date, text, uuid) to authenticated;
