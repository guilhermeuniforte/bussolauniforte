-- Módulo 33 — Parcelas "sem informação" e inadimplentes (14/12/2026, D167).
--
-- As parcelas das apólices importadas não têm informação de pagamento: em vez de virarem
-- "atrasadas" pela data (e gerarem aviso), ficam "sem_informacao" até chegarem os relatórios da
-- Uniforte (comissões recebidas → paga; contas a receber → atrasada). A regra da data
-- (seguranca.ajustar_parcela e a rotina diária) só mexe em a_vencer/atrasada, então não toca nelas.

alter table public.parcelas drop constraint parcelas_status_check;
alter table public.parcelas add constraint parcelas_status_check
  check (status = any (array['a_vencer', 'atrasada', 'paga', 'cancelada', 'sem_informacao']));

-- Todas as parcelas em aberto que existem hoje (apólices e faturas importadas) ficam sem informação.
update public.parcelas set status = 'sem_informacao' where status in ('a_vencer', 'atrasada');

-- "abertas" passa a incluir as sem informação.
create or replace function public.buscar_parcelas(p_status text default null, p_mes date default null,
  p_cliente uuid default null, p_apolice uuid default null, p_termo text default null, p_limite integer default 300)
returns table(id uuid, apolice_id uuid, cliente_id uuid, cliente_nome text, numero_apolice text, seguradora text,
              ramo text, origem text, origem_descricao text, numero integer, qtd integer, vencimento date,
              valor numeric, status text, data_pagamento date, editada boolean)
language sql
stable
set search_path to ''
as $function$
  select p.id, a.id, c.id, c.nome, coalesce(a.numero_apolice, a.numero_proposta), s.nome, r.nome,
         case when p.averbacao_id is not null then 'averbacao' when p.endosso_id is not null then 'endosso' else 'apolice' end,
         case when p.averbacao_id is not null then 'Fatura ' || to_char(av.competencia, 'MM/YYYY')
              when p.endosso_id is not null then 'Endosso ' || coalesce(e.numero_endosso, '')
              else 'Apólice' end,
         p.numero,
         (select count(*)::int from public.parcelas x where x.apolice_id = p.apolice_id
            and x.endosso_id is not distinct from p.endosso_id and x.averbacao_id is not distinct from p.averbacao_id),
         p.vencimento, p.valor, p.status, p.data_pagamento, p.editada
    from public.parcelas p
    join public.apolices a on a.id = p.apolice_id
    join public.clientes c on c.id = a.cliente_id
    join public.seguradoras s on s.id = a.seguradora_id
    join public.ramos r on r.id = a.ramo_id
    left join public.endossos e on e.id = p.endosso_id
    left join public.averbacoes av on av.id = p.averbacao_id
   where (p_status is null or p.status = p_status
          or (p_status = 'abertas' and p.status in ('a_vencer', 'atrasada', 'sem_informacao')))
     and (p_mes is null or date_trunc('month', p.vencimento) = date_trunc('month', p_mes))
     and (p_cliente is null or a.cliente_id = p_cliente)
     and (p_apolice is null or p.apolice_id = p_apolice)
     and (nullif(trim(coalesce(p_termo, '')), '') is null
          or lower(c.nome) like '%' || lower(trim(p_termo)) || '%'
          or seguranca.normalizar_numero(a.numero_apolice) like '%' || coalesce(seguranca.normalizar_numero(p_termo), '') || '%')
   order by p.vencimento, c.nome, p.numero
   limit least(greatest(p_limite, 1), 1000);
$function$;

-- Indicadores: conta também as parcelas sem informação (à parte das atrasadas).
create or replace function public.indicadores_financeiro(p_mes date)
returns jsonb
language sql
stable
set search_path to ''
as $function$
  with mes as (select date_trunc('month', p_mes)::date as m)
  select jsonb_build_object(
    'parcelas_atrasadas', (select count(*) from public.parcelas where status = 'atrasada'),
    'valor_atrasado', (select coalesce(sum(valor), 0) from public.parcelas where status = 'atrasada'),
    'parcelas_sem_informacao', (select count(*) from public.parcelas where status = 'sem_informacao'),
    'parcelas_mes', (select count(*) from public.parcelas, mes where status in ('a_vencer', 'atrasada') and date_trunc('month', vencimento) = mes.m),
    'valor_parcelas_mes', (select coalesce(sum(valor), 0) from public.parcelas, mes where status in ('a_vencer', 'atrasada') and date_trunc('month', vencimento) = mes.m),
    'comissao_prevista', (select coalesce(sum(valor_corretora), 0) from public.comissoes, mes where competencia = mes.m and status <> 'cancelada'),
    'comissao_a_receber', (select coalesce(sum(valor_corretora), 0) from public.comissoes, mes where competencia = mes.m and status = 'prevista'),
    'comissao_recebida', (select coalesce(sum(valor_recebido), 0) from public.comissoes, mes where competencia = mes.m and status in ('recebida', 'divergente')),
    'divergentes', (select count(*) from public.comissoes where status = 'divergente'),
    'linhas_pendentes', (select count(*) from public.importacao_linhas l join public.importacoes_comissao i on i.id = l.importacao_id
                          where l.status = 'pendente' and i.desfeita_em is null),
    'atrasadas_anteriores', (select count(*) from public.comissoes, mes where competencia < mes.m and status = 'prevista'));
$function$;

-- Inadimplentes: clientes com parcelas atrasadas (quanto, desde quando, quantas, de quais apólices).
-- Roda com a sessão do usuário (RLS vale).
create or replace function public.inadimplentes()
returns table(cliente_id uuid, cliente_nome text, documento text, telefone text, whatsapp text, email text,
              corretor_nome text, parcelas integer, valor numeric, desde date, dias_atraso integer,
              apolices text[], ultimo_pagamento date)
language sql
stable
set search_path to ''
as $function$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d)
  select c.id, c.nome, c.documento, c.telefone, c.whatsapp, c.email,
         pf.nome,
         count(*)::int, sum(p.valor), min(p.vencimento), (hoje.d - min(p.vencimento))::int,
         array_agg(distinct coalesce(a.numero_apolice, a.numero_proposta, 'sem número')),
         (select max(x.data_pagamento) from public.parcelas x join public.apolices y on y.id = x.apolice_id
           where y.cliente_id = c.id and x.status = 'paga')
    from public.parcelas p
    join public.apolices a on a.id = p.apolice_id
    join public.clientes c on c.id = a.cliente_id
    left join public.perfis pf on pf.id = c.corretor_responsavel_id
    cross join hoje
   where p.status = 'atrasada'
   group by c.id, c.nome, c.documento, c.telefone, c.whatsapp, c.email, pf.nome, hoje.d
   order by min(p.vencimento), sum(p.valor) desc;
$function$;
revoke all on function public.inadimplentes() from public, anon;
grant execute on function public.inadimplentes() to authenticated;
