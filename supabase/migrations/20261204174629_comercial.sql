-- Módulo 9 — Comercial: oportunidades (funil), cotações por seguradora, venda cruzada e follow-up.
-- Não há multicálculo: as cotações são feitas nos portais das seguradoras e registradas aqui.
-- As renovações do Módulo 7 aparecem no funil (buscar_funil) sem duplicar dados.

create table public.oportunidades (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  corretor_id uuid not null references public.perfis (id) on delete restrict,
  ramo_id uuid references public.ramos (id) on delete set null,
  tipo text not null default 'seguro_novo' check (tipo in ('seguro_novo', 'venda_cruzada', 'endosso')),
  etapa text not null default 'lead'
    check (etapa in ('lead', 'qualificacao', 'cotacao', 'proposta_enviada', 'negociacao', 'ganha', 'perdida')),
  titulo text check (length(titulo) <= 160),
  valor_estimado numeric(14, 2) check (valor_estimado >= 0),
  probabilidade int check (probabilidade between 0 and 100),
  data_prevista date,
  proximo_contato date,
  origem text check (origem in ('indicacao', 'carteira', 'site', 'redes_sociais', 'evento', 'prospeccao', 'uniforte', 'outro')),
  motivo_perda text check (motivo_perda in ('preco', 'concorrencia', 'cliente_desistiu', 'sem_retorno', 'recusa_seguradora', 'outro')),
  apolice_id uuid references public.apolices (id) on delete set null,
  apolice_origem_id uuid references public.apolices (id) on delete set null,
  observacoes text check (length(observacoes) <= 3000),
  concluida_em timestamptz,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (etapa = 'perdida' or motivo_perda is null)
);
create index oportunidades_cliente_idx on public.oportunidades (cliente_id);
create index oportunidades_corretor_idx on public.oportunidades (corretor_id);
create index oportunidades_etapa_idx on public.oportunidades (etapa);
create index oportunidades_contato_idx on public.oportunidades (proximo_contato) where etapa not in ('ganha', 'perdida');
comment on table public.oportunidades is 'Funil comercial. Renovações ficam em renovacoes e aparecem no funil por buscar_funil().';

-- Histórico das etapas (para conversão por etapa e tempo de fechamento).
create table public.oportunidade_etapas (
  id bigint generated always as identity primary key,
  oportunidade_id uuid not null references public.oportunidades (id) on delete cascade,
  etapa text not null,
  usuario_id uuid references public.perfis (id) on delete set null default auth.uid(),
  em timestamptz not null default now()
);
create index oportunidade_etapas_op_idx on public.oportunidade_etapas (oportunidade_id, em);

create table public.cotacoes (
  id uuid primary key default gen_random_uuid(),
  oportunidade_id uuid references public.oportunidades (id) on delete cascade,
  renovacao_id uuid references public.renovacoes (id) on delete cascade,
  seguradora_id uuid not null references public.seguradoras (id) on delete restrict,
  produto_id uuid references public.produtos (id) on delete set null,
  numero_cotacao text check (length(numero_cotacao) <= 60),
  premio_liquido numeric(14, 2) check (premio_liquido >= 0),
  premio_total numeric(14, 2) check (premio_total >= 0),
  forma_pagamento text check (forma_pagamento in ('boleto', 'debito', 'cartao', 'carne', 'pix', 'outro')),
  qtd_parcelas int check (qtd_parcelas between 1 and 24),
  franquia text check (length(franquia) <= 300),
  coberturas text check (length(coberturas) <= 3000),
  percentual_comissao numeric(5, 2) check (percentual_comissao between 0 and 100),
  validade date,
  status text not null default 'solicitada'
    check (status in ('solicitada', 'recebida', 'recusada', 'escolhida', 'descartada')),
  observacoes text check (length(observacoes) <= 1000),
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((oportunidade_id is null) <> (renovacao_id is null))
);
create index cotacoes_oportunidade_idx on public.cotacoes (oportunidade_id);
create index cotacoes_renovacao_idx on public.cotacoes (renovacao_id);
create index cotacoes_validade_idx on public.cotacoes (validade) where status in ('recebida', 'escolhida');
create unique index cotacoes_uma_escolhida_op on public.cotacoes (oportunidade_id) where status = 'escolhida' and oportunidade_id is not null;
create unique index cotacoes_uma_escolhida_ren on public.cotacoes (renovacao_id) where status = 'escolhida' and renovacao_id is not null;
comment on table public.cotacoes is 'Cotações registradas (feitas nos portais). Ligadas a uma oportunidade OU a uma renovação.';

alter table public.documentos
  add constraint documentos_cotacao_fk foreign key (cotacao_id) references public.cotacoes (id) on delete set null;
create index documentos_cotacao_idx on public.documentos (cotacao_id) where cotacao_id is not null;

-- Regras de venda cruzada (editáveis): "tem algum destes ramos" e "não tem nenhum destes" → sugere um ramo.
create table public.regras_venda_cruzada (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 3 and 120),
  tem_ramos uuid[] not null default '{}',
  nao_tem_ramos uuid[] not null default '{}',
  tipo_cliente text check (tipo_cliente in ('pf', 'pj')),
  ramo_sugerido_id uuid not null references public.ramos (id) on delete cascade,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

insert into public.regras_venda_cruzada (nome, tem_ramos, nao_tem_ramos, tipo_cliente, ramo_sugerido_id)
select 'Tem auto e não tem residencial',
       array(select id from public.ramos where nome in ('Auto')),
       array(select id from public.ramos where nome in ('Residencial')),
       'pf', (select id from public.ramos where nome = 'Residencial')
 where exists (select 1 from public.ramos where nome = 'Residencial');
insert into public.regras_venda_cruzada (nome, tem_ramos, nao_tem_ramos, tipo_cliente, ramo_sugerido_id)
select 'Transportadora sem RCF-DC',
       array(select id from public.ramos where nome in ('RCTR-C')),
       array(select id from public.ramos where nome in ('RCF-DC')),
       null, (select id from public.ramos where nome = 'RCF-DC')
 where exists (select 1 from public.ramos where nome = 'RCF-DC');
insert into public.regras_venda_cruzada (nome, tem_ramos, nao_tem_ramos, tipo_cliente, ramo_sugerido_id)
select 'Empresa sem vida em grupo',
       '{}',
       array(select id from public.ramos where nome in ('Vida em grupo')),
       'pj', (select id from public.ramos where nome = 'Vida em grupo')
 where exists (select 1 from public.ramos where nome = 'Vida em grupo');
insert into public.regras_venda_cruzada (nome, tem_ramos, nao_tem_ramos, tipo_cliente, ramo_sugerido_id)
select 'Frota ou caminhão sem RCTR-C',
       array(select id from public.ramos where nome in ('Frota', 'Caminhão')),
       array(select id from public.ramos where nome in ('RCTR-C')),
       'pj', (select id from public.ramos where nome = 'RCTR-C')
 where exists (select 1 from public.ramos where nome = 'RCTR-C');

-- =====================================================================================
-- Regras de etapa e gatilhos
-- =====================================================================================
create or replace function seguranca.ajustar_oportunidade()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.etapa in ('ganha', 'perdida') then
    if tg_op = 'INSERT' or old.etapa is distinct from new.etapa then
      new.concluida_em := now();
    end if;
  else
    new.concluida_em := null;
    new.motivo_perda := null;
  end if;
  if new.etapa = 'perdida' and new.motivo_perda is null then
    raise exception 'Informe o motivo da perda.' using errcode = '23514';
  end if;
  -- Probabilidade padrão por etapa quando ninguém informou.
  if new.probabilidade is null or (tg_op = 'UPDATE' and old.etapa is distinct from new.etapa
                                   and old.probabilidade is not distinct from
                                       case old.etapa when 'lead' then 10 when 'qualificacao' then 20 when 'cotacao' then 40
                                                      when 'proposta_enviada' then 60 when 'negociacao' then 80
                                                      when 'ganha' then 100 else 0 end) then
    new.probabilidade := case new.etapa when 'lead' then 10 when 'qualificacao' then 20 when 'cotacao' then 40
                                        when 'proposta_enviada' then 60 when 'negociacao' then 80
                                        when 'ganha' then 100 else 0 end;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_oportunidade() from public, anon;
create trigger oportunidades_ajustar before insert or update on public.oportunidades
  for each row execute function seguranca.ajustar_oportunidade();

create or replace function seguranca.historico_etapa_oportunidade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or old.etapa is distinct from new.etapa then
    insert into public.oportunidade_etapas (oportunidade_id, etapa, usuario_id) values (new.id, new.etapa, auth.uid());
  end if;
  return null;
end;
$$;
revoke all on function seguranca.historico_etapa_oportunidade() from public, anon;
create trigger oportunidades_historico after insert or update on public.oportunidades
  for each row execute function seguranca.historico_etapa_oportunidade();

-- Escolher uma cotação desmarca a escolhida anterior da mesma oportunidade/renovação.
create or replace function seguranca.ajustar_cotacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'escolhida' and (tg_op = 'INSERT' or old.status is distinct from 'escolhida') then
    update public.cotacoes set status = 'recebida'
     where status = 'escolhida' and id <> new.id
       and (oportunidade_id = new.oportunidade_id or renovacao_id = new.renovacao_id);
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_cotacao() from public, anon;
create trigger cotacoes_ajustar before insert or update on public.cotacoes
  for each row execute function seguranca.ajustar_cotacao();

-- Apólice cadastrada a partir de uma oportunidade (apolice_id preenchido) marca "ganha".
create or replace function public.ganhar_oportunidade(p_oportunidade uuid, p_apolice uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.pode_editar_cliente((select cliente_id from public.oportunidades where id = p_oportunidade)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.oportunidades
     set etapa = 'ganha', apolice_id = coalesce(p_apolice, apolice_id)
   where id = p_oportunidade;
end;
$$;
revoke all on function public.ganhar_oportunidade(uuid, uuid) from public, anon;
grant execute on function public.ganhar_oportunidade(uuid, uuid) to authenticated;

-- =====================================================================================
-- RLS (segue o cliente)
-- =====================================================================================
create or replace function seguranca.cliente_da_oportunidade(p_oportunidade uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cliente_id from public.oportunidades where id = p_oportunidade;
$$;
revoke all on function seguranca.cliente_da_oportunidade(uuid) from public, anon;
grant execute on function seguranca.cliente_da_oportunidade(uuid) to authenticated;

create or replace function seguranca.cliente_da_cotacao(p_oportunidade uuid, p_renovacao uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(seguranca.cliente_da_oportunidade(p_oportunidade), seguranca.cliente_da_renovacao(p_renovacao));
$$;
revoke all on function seguranca.cliente_da_cotacao(uuid, uuid) from public, anon;
grant execute on function seguranca.cliente_da_cotacao(uuid, uuid) to authenticated;

alter table public.oportunidades enable row level security;
create policy "oportunidades: quem vê o cliente lê" on public.oportunidades
  for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "oportunidades: quem edita o cliente insere" on public.oportunidades
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "oportunidades: quem edita o cliente altera" on public.oportunidades
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_id))) with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "oportunidades: admin exclui" on public.oportunidades
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.oportunidade_etapas enable row level security;
create policy "oportunidade_etapas: quem vê o cliente lê" on public.oportunidade_etapas
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_oportunidade(oportunidade_id))));

alter table public.cotacoes enable row level security;
create policy "cotacoes: quem vê o cliente lê" on public.cotacoes
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_cotacao(oportunidade_id, renovacao_id))));
create policy "cotacoes: quem edita o cliente insere" on public.cotacoes
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_cotacao(oportunidade_id, renovacao_id))));
create policy "cotacoes: quem edita o cliente altera" on public.cotacoes
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_cotacao(oportunidade_id, renovacao_id))))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_cotacao(oportunidade_id, renovacao_id))));
create policy "cotacoes: quem edita o cliente exclui" on public.cotacoes
  for delete to authenticated using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_cotacao(oportunidade_id, renovacao_id))));

alter table public.regras_venda_cruzada enable row level security;
create policy "regras_venda_cruzada: usuários ativos leem" on public.regras_venda_cruzada
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "regras_venda_cruzada: usuários ativos inserem" on public.regras_venda_cruzada
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "regras_venda_cruzada: usuários ativos alteram" on public.regras_venda_cruzada
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "regras_venda_cruzada: usuários ativos excluem" on public.regras_venda_cruzada
  for delete to authenticated using ((select seguranca.usuario_ativo()));

do $$
declare
  t text;
begin
  foreach t in array array['oportunidades', 'cotacoes', 'regras_venda_cruzada'] loop
    execute format('create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
    execute format('create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;

-- =====================================================================================
-- Consultas
-- =====================================================================================
-- Funil: oportunidades + renovações (mapeadas para as etapas do funil, só leitura aqui).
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
         jsonb_build_array(jsonb_build_object('id', p.id, 'nome', p.nome)), r.nome, o.ramo_id, o.titulo,
         o.valor_estimado, o.probabilidade, o.data_prevista, o.proximo_contato, o.motivo_perda,
         (select count(*)::int from public.cotacoes k where k.oportunidade_id = o.id), o.apolice_id, o.criado_em, o.concluida_em
    from public.oportunidades o
    join public.clientes c on c.id = o.cliente_id
    join public.perfis p on p.id = o.corretor_id
    left join public.ramos r on r.id = o.ramo_id, corte
   where (p_corretor is null or o.corretor_id = p_corretor)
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

-- Venda cruzada: clientes ativos com apólice vigente que casam com as regras e ainda não têm
-- oportunidade aberta (nem apólice vigente) do ramo sugerido.
create or replace function public.oportunidades_carteira(p_corretor uuid default null)
returns table (
  regra_id uuid, regra text, cliente_id uuid, cliente_nome text, cliente_tipo text, ramo_sugerido_id uuid,
  ramo_sugerido text, corretor_id uuid, corretor text, ramos_atuais text
)
language sql
stable
set search_path = ''
as $$
  with vigentes as (
    select a.cliente_id, a.ramo_id
      from public.apolices a
     where a.cancelada_em is null and current_date between a.inicio_vigencia and a.fim_vigencia
  ),
  carteira as (
    select c.id, c.nome, c.tipo, c.corretor_responsavel_id, array_agg(distinct v.ramo_id) as ramos
      from public.clientes c join vigentes v on v.cliente_id = c.id
     where c.status = 'ativo'
     group by c.id
  )
  select g.id, g.nome, k.id, k.nome, k.tipo, g.ramo_sugerido_id, rs.nome, k.corretor_responsavel_id, p.nome,
         (select string_agg(r.nome, ', ' order by r.nome) from public.ramos r where r.id = any (k.ramos))
    from public.regras_venda_cruzada g
    join carteira k on (g.tipo_cliente is null or g.tipo_cliente = k.tipo)
                   and (cardinality(g.tem_ramos) = 0 or k.ramos && g.tem_ramos)
                   and not (k.ramos && g.nao_tem_ramos)
                   and not (g.ramo_sugerido_id = any (k.ramos))
    join public.ramos rs on rs.id = g.ramo_sugerido_id
    left join public.perfis p on p.id = k.corretor_responsavel_id
   where g.ativo
     and (p_corretor is null or k.corretor_responsavel_id = p_corretor)
     and not exists (select 1 from public.oportunidades o where o.cliente_id = k.id and o.ramo_id = g.ramo_sugerido_id
                       and (o.etapa not in ('ganha', 'perdida') or o.concluida_em > now() - interval '90 days'))
   order by k.nome, g.nome
   limit 500;
$$;
revoke all on function public.oportunidades_carteira(uuid) from public, anon;
grant execute on function public.oportunidades_carteira(uuid) to authenticated;

-- Indicadores do período (oportunidades criadas no período): conversão, tempo de fechamento,
-- por etapa alcançada, por corretor e por ramo.
create or replace function public.indicadores_comercial(p_inicio date, p_fim date, p_corretor uuid default null)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with b as (
    select o.*, p.nome as corretor_nome, r.nome as ramo_nome
      from public.oportunidades o
      join public.perfis p on p.id = o.corretor_id
      left join public.ramos r on r.id = o.ramo_id
     where (o.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
       and (p_corretor is null or o.corretor_id = p_corretor)
  ),
  ordem(etapa, n) as (values ('lead', 1), ('qualificacao', 2), ('cotacao', 3), ('proposta_enviada', 4), ('negociacao', 5), ('ganha', 6)),
  alcancou as (
    select b.id, max(o.n) as n
      from b join public.oportunidade_etapas e on e.oportunidade_id = b.id join ordem o on o.etapa = e.etapa
     group by b.id
  )
  select jsonb_build_object(
    'total', (select count(*) from b),
    'abertas', (select count(*) from b where etapa not in ('ganha', 'perdida')),
    'ganhas', (select count(*) from b where etapa = 'ganha'),
    'perdidas', (select count(*) from b where etapa = 'perdida'),
    'valor_aberto', (select coalesce(sum(valor_estimado), 0) from b where etapa not in ('ganha', 'perdida')),
    'valor_ponderado', (select coalesce(sum(valor_estimado * probabilidade / 100.0), 0) from b where etapa not in ('ganha', 'perdida')),
    'valor_ganho', (select coalesce(sum(valor_estimado), 0) from b where etapa = 'ganha'),
    'conversao', (select case when count(*) filter (where etapa in ('ganha', 'perdida')) = 0 then null
                              else round(100.0 * count(*) filter (where etapa = 'ganha') / count(*) filter (where etapa in ('ganha', 'perdida')), 1) end from b),
    'dias_fechamento', (select round(avg(extract(epoch from concluida_em - criado_em) / 86400)::numeric, 1) from b where etapa = 'ganha'),
    'por_etapa', (select coalesce(jsonb_agg(jsonb_build_object('etapa', o.etapa, 'qtd',
                     (select count(*) from alcancou a where a.n >= o.n)) order by o.n), '[]'::jsonb) from ordem o),
    'por_corretor', (select coalesce(jsonb_agg(x order by (x ->> 'total')::int desc), '[]'::jsonb) from (
                     select jsonb_build_object('nome', corretor_nome, 'total', count(*), 'ganhas', count(*) filter (where etapa = 'ganha'),
                            'perdidas', count(*) filter (where etapa = 'perdida'),
                            'conversao', case when count(*) filter (where etapa in ('ganha', 'perdida')) = 0 then null
                                              else round(100.0 * count(*) filter (where etapa = 'ganha') / count(*) filter (where etapa in ('ganha', 'perdida')), 1) end) x
                       from b group by corretor_nome) t),
    'por_ramo', (select coalesce(jsonb_agg(x order by (x ->> 'total')::int desc), '[]'::jsonb) from (
                     select jsonb_build_object('nome', coalesce(ramo_nome, 'Sem ramo'), 'total', count(*), 'ganhas', count(*) filter (where etapa = 'ganha'),
                            'perdidas', count(*) filter (where etapa = 'perdida'),
                            'conversao', case when count(*) filter (where etapa in ('ganha', 'perdida')) = 0 then null
                                              else round(100.0 * count(*) filter (where etapa = 'ganha') / count(*) filter (where etapa in ('ganha', 'perdida')), 1) end) x
                       from b group by ramo_nome) t),
    'motivos', (select coalesce(jsonb_agg(jsonb_build_object('motivo', motivo_perda, 'qtd', qtd) order by qtd desc), '[]'::jsonb)
                  from (select motivo_perda, count(*) as qtd from b where etapa = 'perdida' group by motivo_perda) m),
    'cotacoes_vencendo', (select count(*) from public.cotacoes k
                           left join public.oportunidades o on o.id = k.oportunidade_id
                           left join public.renovacoes rn on rn.id = k.renovacao_id
                          where k.status in ('recebida', 'escolhida') and k.validade between current_date and current_date + 3
                            and coalesce(o.etapa, '') not in ('ganha', 'perdida')
                            and coalesce(rn.etapa, '') not in ('renovada', 'perdida', 'nao_renovar')));
$$;
revoke all on function public.indicadores_comercial(date, date, uuid) from public, anon;
grant execute on function public.indicadores_comercial(date, date, uuid) to authenticated;

-- =====================================================================================
-- Rotina diária (07:10): follow-up do dia e cotações perto de vencer a validade.
-- =====================================================================================
create or replace function public.rotina_comercial(p_hoje date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v_push timestamptz := ((v_hoje + time '08:00') at time zone 'America/Sao_Paulo');
  v_exec bigint;
  v_avisos int := 0;
  r record;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina, detalhes) values ('comercial', jsonb_build_object('dia', v_hoje))
  returning id into v_exec;

  for r in
    select o.id, o.corretor_id, c.nome as cliente, o.proximo_contato
      from public.oportunidades o join public.clientes c on c.id = o.cliente_id
     where o.etapa not in ('ganha', 'perdida') and o.proximo_contato between v_hoje - 3 and v_hoje
  loop
    if seguranca.notificar(r.corretor_id, 'cotacao',
         case when r.proximo_contato = v_hoje then 'Follow-up de oportunidade hoje' else 'Follow-up de oportunidade atrasado' end,
         format('%s — contato combinado para %s.', r.cliente, to_char(r.proximo_contato, 'DD/MM/YYYY')),
         '/comercial/' || r.id, format('followup:%s:%s', r.id, r.proximo_contato), 'cotacao:followup', v_push) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;

  for r in
    select k.id, k.validade, c.nome as cliente, coalesce(o.corretor_id, rr.corretor_id) as corretor_id,
           coalesce('/comercial/' || o.id, '/renovacoes/' || k.renovacao_id) as link
      from public.cotacoes k
      left join public.oportunidades o on o.id = k.oportunidade_id
      left join public.renovacoes rn on rn.id = k.renovacao_id
      left join public.renovacao_responsaveis rr on rr.renovacao_id = rn.id
      left join public.apolices a on a.id = rn.apolice_id
      join public.clientes c on c.id = coalesce(o.cliente_id, a.cliente_id)
     where k.status in ('recebida', 'escolhida') and k.validade between v_hoje and v_hoje + 3
       and coalesce(o.etapa, '') not in ('ganha', 'perdida')
       and coalesce(rn.etapa, '') not in ('renovada', 'perdida', 'nao_renovar')
  loop
    if r.corretor_id is not null and seguranca.notificar(r.corretor_id, 'cotacao',
         case when r.validade = v_hoje then 'Cotação vence hoje' else format('Cotação vence em %s dia(s)', r.validade - v_hoje) end,
         format('%s — validade da cotação em %s.', r.cliente, to_char(r.validade, 'DD/MM/YYYY')),
         r.link, format('cotacao:%s:validade', r.id), 'cotacao:validade', v_push) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;

  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso', detalhes = detalhes || jsonb_build_object('avisos', v_avisos)
   where id = v_exec;
  return jsonb_build_object('dia', v_hoje, 'avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_comercial(date) from public, anon;
grant execute on function public.rotina_comercial(date) to authenticated;

-- Histórico do cliente passa a mostrar oportunidades.
create or replace function public.historico_cliente(p_cliente_id uuid)
returns table (criado_em timestamptz, acao text, tabela text, autor text, campos text[])
language sql
stable
security definer
set search_path = ''
as $$
  select a.criado_em, a.acao, a.tabela, p.nome,
    case when a.acao = 'update' then array(
      select k from jsonb_object_keys(a.dados_depois) k
      where k not in ('atualizado_em') and (a.dados_antes -> k) is distinct from (a.dados_depois -> k)
      order by k)
    end
  from public.auditoria a
  left join public.perfis p on p.id = a.usuario_id
  where seguranca.pode_ver_cliente(p_cliente_id)
    and (
      (a.tabela = 'clientes' and a.registro_id = p_cliente_id::text)
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos', 'apolices', 'oportunidades')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela in ('renovacoes', 'parcelas', 'comissoes') and a.usuario_id is not null
          and seguranca.cliente_da_apolice((coalesce(a.dados_depois, a.dados_antes) ->> 'apolice_id')::uuid) = p_cliente_id)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

-- Push: "N avisos comerciais" ao agrupar (cotação/follow-up) — mantém o resto como no Módulo 8.
create or replace function public.push_preparar()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agora time := (now() at time zone 'America/Sao_Paulo')::time;
  v_saida jsonb := '[]'::jsonb;
  u record;
  g record;
  v_grupos jsonb;
  v_ids uuid[];
  v_qtd int;
begin
  update public.notificacoes set push_status = 'ignorada'
   where push_status = 'pendente' and enviar_push_apos < now() - interval '24 hours';

  update public.notificacoes n set push_status = 'ignorada'
    from public.perfis p
    left join public.preferencias_notificacao pr on pr.usuario_id = p.id
   where n.push_status = 'pendente' and p.id = n.usuario_id
     and (not p.ativo or coalesce(not pr.push_ativo, false) or n.tipo = any (coalesce(pr.tipos_desligados, '{}')));

  update public.notificacoes n set push_status = 'sem_aparelho'
   where n.push_status = 'pendente'
     and not exists (select 1 from public.push_inscricoes i where i.usuario_id = n.usuario_id);

  for u in
    select n.usuario_id
      from public.notificacoes n
      left join public.preferencias_notificacao pr on pr.usuario_id = n.usuario_id
     where n.push_status = 'pendente' and n.enviar_push_apos <= now()
       and not (pr.silencio_inicio is not null and (
             (pr.silencio_inicio <= pr.silencio_fim and v_agora >= pr.silencio_inicio and v_agora < pr.silencio_fim)
          or (pr.silencio_inicio > pr.silencio_fim and (v_agora >= pr.silencio_inicio or v_agora < pr.silencio_fim))))
     group by n.usuario_id
  loop
    v_grupos := '[]'::jsonb;
    for g in
      select coalesce(n.grupo, n.id::text) as grupo, n.tipo, array_agg(n.id order by n.criado_em) as ids,
             count(*)::int as qtd, min(n.titulo) as titulo, min(n.link) as link
        from public.notificacoes n
       where n.usuario_id = u.usuario_id and n.push_status = 'pendente' and n.enviar_push_apos <= now()
       group by coalesce(n.grupo, n.id::text), n.tipo
       order by min(n.criado_em)
    loop
      v_grupos := v_grupos || jsonb_build_array(jsonb_build_object(
        'ids', to_jsonb(g.ids),
        'titulo', case when g.qtd = 1 then g.titulo
                       when g.tipo = 'renovacao' then
                         regexp_replace(g.titulo, '^Renovação vence', format('%s renovações vencem', g.qtd))
                       when g.tipo = 'parcela' then format('%s parcelas em atraso', g.qtd)
                       when g.grupo = 'cotacao:followup' then format('%s follow-ups de oportunidades', g.qtd)
                       when g.grupo = 'cotacao:validade' then format('%s cotações perto de vencer', g.qtd)
                       else format('%s avisos: %s', g.qtd, g.titulo) end,
        'link', case when g.qtd = 1 then g.link when g.tipo = 'renovacao' then '/renovacoes'
                     when g.tipo = 'parcela' then '/financeiro/parcelas?status=atrasada'
                     when g.tipo = 'cotacao' then '/comercial' else '/notificacoes' end,
        'tag', g.grupo));
    end loop;

    if jsonb_array_length(v_grupos) > 3 then
      select array_agg(x.v::uuid), count(*)::int into v_ids, v_qtd
        from jsonb_array_elements(v_grupos) as e(v), jsonb_array_elements_text(e.v -> 'ids') as x(v);
      v_saida := v_saida || jsonb_build_array(jsonb_build_object(
        'usuario_id', u.usuario_id, 'ids', to_jsonb(v_ids),
        'titulo', format('Resumo: %s avisos novos', v_qtd), 'link', '/notificacoes', 'tag', 'resumo'));
    else
      select v_saida || coalesce(jsonb_agg(e.v || jsonb_build_object('usuario_id', u.usuario_id)), '[]'::jsonb)
        into v_saida from jsonb_array_elements(v_grupos) as e(v);
    end if;
  end loop;

  return jsonb_build_object(
    'mensagens', v_saida,
    'inscricoes', coalesce((
      select jsonb_agg(jsonb_build_object('usuario_id', i.usuario_id, 'endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth))
        from public.push_inscricoes i
       where i.usuario_id in (select (m ->> 'usuario_id')::uuid from jsonb_array_elements(v_saida) m)), '[]'::jsonb));
end;
$$;
revoke all on function public.push_preparar() from public, anon, authenticated;
grant execute on function public.push_preparar() to service_role;

select cron.schedule('bussola-comercial-diaria', '10 10 * * *', $$select public.rotina_comercial()$$);
