-- Módulo 6 — Apólices e endossos: apólices (com divisão da comissão entre Uniforte e corretores),
-- itens segurados, coberturas, endossos (que alteram itens/coberturas sem apagar o histórico)
-- e averbações mensais das apólices abertas de transporte.
-- Prêmio (dinheiro do cliente para a seguradora) e comissão (receita) ficam sempre separados.
-- Acesso segue o cliente: pode_ver_cliente() / pode_editar_cliente(). Excluir apólice: só admin.

-- =====================================================================================
-- Apólices
-- =====================================================================================
create table public.apolices (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  seguradora_id uuid not null references public.seguradoras (id) on delete restrict,
  ramo_id uuid not null references public.ramos (id) on delete restrict,
  produto_id uuid references public.produtos (id) on delete restrict,
  parceiro_id uuid references public.parceiros (id) on delete set null,
  numero_apolice text,
  numero_proposta text,
  tipo text not null default 'individual' check (tipo in ('individual', 'frota', 'aberta_averbavel', 'coletiva')),
  inicio_vigencia date not null,
  fim_vigencia date not null,
  premio_liquido numeric(14, 2) not null default 0 check (premio_liquido >= 0),
  iof numeric(14, 2) not null default 0 check (iof >= 0),
  adicional_fracionamento numeric(14, 2) not null default 0 check (adicional_fracionamento >= 0),
  custo_apolice numeric(14, 2) not null default 0 check (custo_apolice >= 0),
  premio_total numeric(14, 2) generated always as (premio_liquido + iof + adicional_fracionamento + custo_apolice) stored,
  forma_pagamento text check (forma_pagamento in ('boleto', 'debito', 'cartao', 'carne', 'pix', 'outro')),
  qtd_parcelas int not null default 1 check (qtd_parcelas between 1 and 24),
  -- Comissão: % do prêmio líquido pago pela seguradora; parte do parceiro em % da comissão.
  percentual_comissao numeric(5, 2) check (percentual_comissao between 0 and 100),
  percentual_parceiro numeric(5, 2) not null default 0 check (percentual_parceiro between 0 and 100),
  comissao_total numeric(14, 2) generated always as (round(premio_liquido * coalesce(percentual_comissao, 0) / 100, 2)) stored,
  emitida_em date,
  cancelada_em date,
  apolice_anterior_id uuid references public.apolices (id) on delete set null,
  observacoes text,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim_vigencia >= inicio_vigencia),
  check (apolice_anterior_id is distinct from id)
);
create unique index apolices_numero_unico on public.apolices (seguradora_id, upper(numero_apolice)) where numero_apolice is not null;
create index apolices_cliente_idx on public.apolices (cliente_id);
create index apolices_fim_idx on public.apolices (fim_vigencia);
create index apolices_anterior_idx on public.apolices (apolice_anterior_id) where apolice_anterior_id is not null;
comment on table public.apolices is
  'Apólices. premio_total = líquido + IOF + fracionamento + custo. comissao_total = líquido × % comissão (nunca sobre o IOF).';

-- Corretores da venda: % da COMISSÃO TOTAL. Junto com percentual_parceiro, soma 100.
create table public.apolice_corretores (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  corretor_id uuid not null references public.perfis (id) on delete restrict,
  percentual numeric(5, 2) not null check (percentual > 0 and percentual <= 100),
  unique (apolice_id, corretor_id)
);
create index apolice_corretores_corretor_idx on public.apolice_corretores (corretor_id);

-- Situação calculada: proposta → emitida → vigente → vencida | renovada | cancelada.
-- Usável no PostgREST como coluna: select=*,situacao
create or replace function public.situacao(a public.apolices)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when a.cancelada_em is not null then 'cancelada'
    when a.numero_apolice is null and a.emitida_em is null then 'proposta'
    when current_date < a.inicio_vigencia then 'emitida'
    when current_date <= a.fim_vigencia then 'vigente'
    when exists (select 1 from public.apolices r where r.apolice_anterior_id = a.id and r.cancelada_em is null) then 'renovada'
    else 'vencida'
  end;
$$;
grant execute on function public.situacao(public.apolices) to authenticated;

-- =====================================================================================
-- Itens, coberturas, endossos e averbações
-- =====================================================================================
create table public.endossos (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  numero_endosso text,
  tipo text not null check (tipo in ('inclusao_item', 'exclusao_item', 'substituicao_veiculo', 'alteracao_cobertura',
                                     'alteracao_cadastral', 'alteracao_vigencia', 'cancelamento', 'outro')),
  data_emissao date,
  inicio_efeito date,
  descricao text,
  -- Positivo = cobrança do cliente; negativo = restituição.
  premio_endosso numeric(14, 2) not null default 0,
  iof numeric(14, 2) not null default 0,
  percentual_comissao numeric(5, 2) check (percentual_comissao between 0 and 100),
  comissao_endosso numeric(14, 2) generated always as (round(premio_endosso * coalesce(percentual_comissao, 0) / 100, 2)) stored,
  status text not null default 'solicitado' check (status in ('solicitado', 'enviado', 'emitido', 'recusado')),
  -- O que o endosso muda, aplicado quando ele é emitido (ver aplicar_endosso).
  mudancas jsonb not null default '{}'::jsonb,
  aplicado_em timestamptz,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index endossos_apolice_idx on public.endossos (apolice_id);

create table public.itens_apolice (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  bem_id uuid references public.bens (id) on delete set null,
  descricao text not null check (length(trim(descricao)) between 1 and 200),
  dados jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  incluido_endosso_id uuid references public.endossos (id) on delete set null,
  excluido_endosso_id uuid references public.endossos (id) on delete set null,
  substitui_item_id uuid references public.itens_apolice (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index itens_apolice_apolice_idx on public.itens_apolice (apolice_id);
create index itens_apolice_bem_idx on public.itens_apolice (bem_id) where bem_id is not null;

create table public.coberturas (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  item_id uuid references public.itens_apolice (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 160),
  lmi numeric(16, 2) check (lmi >= 0),
  franquia text,
  premio numeric(14, 2) check (premio >= 0),
  ativa boolean not null default true,
  incluida_endosso_id uuid references public.endossos (id) on delete set null,
  excluida_endosso_id uuid references public.endossos (id) on delete set null,
  substitui_cobertura_id uuid references public.coberturas (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index coberturas_apolice_idx on public.coberturas (apolice_id);

-- Averbações: fatura mensal de cada apólice aberta (RCTR-C, RC-DC, RC-V…). Vira boleto.
-- Comissão sobre o prêmio líquido (sem IOF).
create table public.averbacoes (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  competencia date not null check (extract(day from competencia) = 1),
  qtd_embarques int check (qtd_embarques >= 0),
  importancia_segurada numeric(16, 2) check (importancia_segurada >= 0),
  premio_liquido numeric(14, 2) not null default 0 check (premio_liquido >= 0),
  iof numeric(14, 2) not null default 0 check (iof >= 0),
  premio_total numeric(14, 2) generated always as (premio_liquido + iof) stored,
  vencimento date,
  percentual_comissao numeric(5, 2) check (percentual_comissao between 0 and 100),
  comissao numeric(14, 2) generated always as (round(premio_liquido * coalesce(percentual_comissao, 0) / 100, 2)) stored,
  status text not null default 'aberta' check (status in ('aberta', 'faturada', 'paga', 'cancelada')),
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (apolice_id, competencia)
);

-- =====================================================================================
-- RLS (tudo pelo cliente da apólice)
-- =====================================================================================
create or replace function seguranca.cliente_da_apolice(p_apolice_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cliente_id from public.apolices where id = p_apolice_id;
$$;
revoke all on function seguranca.cliente_da_apolice(uuid) from public, anon;
grant execute on function seguranca.cliente_da_apolice(uuid) to authenticated;

alter table public.apolices enable row level security;
create policy "apolices: quem vê o cliente lê" on public.apolices
  for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "apolices: quem edita o cliente insere" on public.apolices
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "apolices: quem edita o cliente altera" on public.apolices
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_id))) with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "apolices: admin exclui" on public.apolices
  for delete to authenticated using ((select seguranca.eh_admin()));

do $$
declare
  t text;
begin
  foreach t in array array['apolice_corretores', 'endossos', 'itens_apolice', 'coberturas', 'averbacoes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: quem vê o cliente lê" on public.%1$I for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_apolice(apolice_id))))', t);
    execute format(
      'create policy "%1$s: quem edita o cliente insere" on public.%1$I for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))))', t);
    execute format(
      'create policy "%1$s: quem edita o cliente altera" on public.%1$I for update to authenticated using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id)))) with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))))', t);
    execute format(
      'create policy "%1$s: quem edita o cliente exclui" on public.%1$I for delete to authenticated using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))))', t);
  end loop;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['apolices', 'apolice_corretores', 'endossos', 'itens_apolice', 'coberturas', 'averbacoes']
  loop
    execute format(
      'create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
  end loop;
  foreach t in array array['apolices', 'endossos', 'itens_apolice', 'coberturas', 'averbacoes']
  loop
    execute format(
      'create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;

-- Averbação só em apólice aberta.
create or replace function seguranca.conferir_averbacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select tipo from public.apolices where id = new.apolice_id) is distinct from 'aberta_averbavel' then
    raise exception 'Averbação só vale para apólice aberta (averbável).' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function seguranca.conferir_averbacao() from public, anon;
create trigger averbacoes_conferir before insert or update on public.averbacoes
  for each row execute function seguranca.conferir_averbacao();

-- Documentos passam a ligar com apólice e endosso.
alter table public.documentos
  add constraint documentos_apolice_fk foreign key (apolice_id) references public.apolices (id) on delete set null,
  add constraint documentos_endosso_fk foreign key (endosso_id) references public.endossos (id) on delete set null;
create index documentos_apolice_idx on public.documentos (apolice_id) where apolice_id is not null;

-- =====================================================================================
-- Salvar apólice + divisão da comissão (tudo junto)
-- p_dados: colunas da apólice; p_corretores: [{ "corretor_id": "...", "percentual": 60 }]
-- Regra: percentual_parceiro + soma dos corretores = 100. (Corretores retirados da divisão são
-- removidos pela aplicação logo depois, com a mesma sessão.)
-- =====================================================================================
create or replace function public.salvar_apolice(p_id uuid, p_dados jsonb, p_corretores jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_soma numeric;
  v_parceiro numeric := coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0);
begin
  select coalesce(sum((c ->> 'percentual')::numeric), 0) into v_soma from jsonb_array_elements(coalesce(p_corretores, '[]')) c;
  if jsonb_array_length(coalesce(p_corretores, '[]')) = 0 then
    raise exception 'Informe ao menos um corretor.' using errcode = '23514';
  end if;
  if round(v_soma + v_parceiro, 2) <> 100 then
    raise exception 'A divisão da comissão precisa somar 100%% (hoje soma %).', round(v_soma + v_parceiro, 2) using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.apolices (
      cliente_id, seguradora_id, ramo_id, produto_id, parceiro_id, numero_apolice, numero_proposta, tipo,
      inicio_vigencia, fim_vigencia, premio_liquido, iof, adicional_fracionamento, custo_apolice, forma_pagamento,
      qtd_parcelas, percentual_comissao, percentual_parceiro, emitida_em, apolice_anterior_id, observacoes)
    select
      (p_dados ->> 'cliente_id')::uuid, (p_dados ->> 'seguradora_id')::uuid, (p_dados ->> 'ramo_id')::uuid,
      nullif(p_dados ->> 'produto_id', '')::uuid, nullif(p_dados ->> 'parceiro_id', '')::uuid,
      nullif(trim(p_dados ->> 'numero_apolice'), ''), nullif(trim(p_dados ->> 'numero_proposta'), ''),
      p_dados ->> 'tipo', (p_dados ->> 'inicio_vigencia')::date, (p_dados ->> 'fim_vigencia')::date,
      coalesce((p_dados ->> 'premio_liquido')::numeric, 0), coalesce((p_dados ->> 'iof')::numeric, 0),
      coalesce((p_dados ->> 'adicional_fracionamento')::numeric, 0), coalesce((p_dados ->> 'custo_apolice')::numeric, 0),
      nullif(p_dados ->> 'forma_pagamento', ''), coalesce((p_dados ->> 'qtd_parcelas')::int, 1),
      (p_dados ->> 'percentual_comissao')::numeric, v_parceiro, nullif(p_dados ->> 'emitida_em', '')::date,
      nullif(p_dados ->> 'apolice_anterior_id', '')::uuid, nullif(p_dados ->> 'observacoes', '')
    returning id into v_id;
  else
    update public.apolices set
      seguradora_id = (p_dados ->> 'seguradora_id')::uuid,
      ramo_id = (p_dados ->> 'ramo_id')::uuid,
      produto_id = nullif(p_dados ->> 'produto_id', '')::uuid,
      parceiro_id = nullif(p_dados ->> 'parceiro_id', '')::uuid,
      numero_apolice = nullif(trim(p_dados ->> 'numero_apolice'), ''),
      numero_proposta = nullif(trim(p_dados ->> 'numero_proposta'), ''),
      tipo = p_dados ->> 'tipo',
      inicio_vigencia = (p_dados ->> 'inicio_vigencia')::date,
      fim_vigencia = (p_dados ->> 'fim_vigencia')::date,
      premio_liquido = coalesce((p_dados ->> 'premio_liquido')::numeric, 0),
      iof = coalesce((p_dados ->> 'iof')::numeric, 0),
      adicional_fracionamento = coalesce((p_dados ->> 'adicional_fracionamento')::numeric, 0),
      custo_apolice = coalesce((p_dados ->> 'custo_apolice')::numeric, 0),
      forma_pagamento = nullif(p_dados ->> 'forma_pagamento', ''),
      qtd_parcelas = coalesce((p_dados ->> 'qtd_parcelas')::int, 1),
      percentual_comissao = (p_dados ->> 'percentual_comissao')::numeric,
      percentual_parceiro = v_parceiro,
      emitida_em = nullif(p_dados ->> 'emitida_em', '')::date,
      apolice_anterior_id = nullif(p_dados ->> 'apolice_anterior_id', '')::uuid,
      observacoes = nullif(p_dados ->> 'observacoes', '')
    where id = v_id;
    if not found then
      raise exception 'Apólice não encontrada.' using errcode = '42501';
    end if;
  end if;

  insert into public.apolice_corretores (apolice_id, corretor_id, percentual)
  select v_id, (c ->> 'corretor_id')::uuid, (c ->> 'percentual')::numeric from jsonb_array_elements(p_corretores) c
  on conflict (apolice_id, corretor_id) do update set percentual = excluded.percentual;

  return v_id;
end;
$$;
revoke all on function public.salvar_apolice(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_apolice(uuid, jsonb, jsonb) to authenticated;

-- =====================================================================================
-- Aplicar endosso emitido: muda itens/coberturas/vigência sem apagar nada.
-- mudancas (conforme o tipo):
--   inclusao_item:        { "novo_item": { "bem_id": "...", "descricao": "...", "dados": {} } }
--   exclusao_item:        { "item_id": "..." }
--   substituicao_veiculo: { "item_id": "...", "novo_item": { ... } }
--   alteracao_cobertura:  { "cobertura_id": "..." (opcional), "nova_cobertura": { "nome", "lmi", "franquia", "premio", "item_id" } }
--   alteracao_vigencia:   { "fim_vigencia": "aaaa-mm-dd" }
--   cancelamento:         { "data_cancelamento": "aaaa-mm-dd" }
-- =====================================================================================
create or replace function public.aplicar_endosso(p_endosso_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  e public.endossos%rowtype;
  m jsonb;
  v_novo uuid;
  v_antigo_fim date;
begin
  select * into e from public.endossos where id = p_endosso_id for update;
  if not found then
    raise exception 'Endosso não encontrado.' using errcode = '42501';
  end if;
  if e.status <> 'emitido' or e.aplicado_em is not null then
    return;
  end if;
  m := e.mudancas;

  if e.tipo in ('exclusao_item', 'substituicao_veiculo') and m ? 'item_id' then
    update public.itens_apolice set ativo = false, excluido_endosso_id = e.id
     where id = (m ->> 'item_id')::uuid and apolice_id = e.apolice_id;
    update public.coberturas set ativa = false, excluida_endosso_id = e.id
     where item_id = (m ->> 'item_id')::uuid and ativa and e.tipo = 'exclusao_item';
  end if;

  if e.tipo in ('inclusao_item', 'substituicao_veiculo') and m ? 'novo_item' then
    insert into public.itens_apolice (apolice_id, bem_id, descricao, dados, incluido_endosso_id, substitui_item_id)
    values (e.apolice_id, nullif(m -> 'novo_item' ->> 'bem_id', '')::uuid,
            coalesce(nullif(m -> 'novo_item' ->> 'descricao', ''), 'Item'), coalesce(m -> 'novo_item' -> 'dados', '{}'),
            e.id, case when e.tipo = 'substituicao_veiculo' then nullif(m ->> 'item_id', '')::uuid end)
    returning id into v_novo;
    -- Na substituição, as coberturas do item antigo passam para o novo (a antiga fica no histórico).
    if e.tipo = 'substituicao_veiculo' and m ? 'item_id' then
      insert into public.coberturas (apolice_id, item_id, nome, lmi, franquia, premio, incluida_endosso_id, substitui_cobertura_id)
      select apolice_id, v_novo, nome, lmi, franquia, premio, e.id, id
        from public.coberturas where item_id = (m ->> 'item_id')::uuid and ativa;
      update public.coberturas set ativa = false, excluida_endosso_id = e.id
       where item_id = (m ->> 'item_id')::uuid and ativa;
    end if;
  end if;

  if e.tipo = 'alteracao_cobertura' then
    if m ? 'cobertura_id' then
      update public.coberturas set ativa = false, excluida_endosso_id = e.id
       where id = (m ->> 'cobertura_id')::uuid and apolice_id = e.apolice_id;
    end if;
    if m ? 'nova_cobertura' then
      insert into public.coberturas (apolice_id, item_id, nome, lmi, franquia, premio, incluida_endosso_id, substitui_cobertura_id)
      values (e.apolice_id, nullif(m -> 'nova_cobertura' ->> 'item_id', '')::uuid,
              coalesce(nullif(m -> 'nova_cobertura' ->> 'nome', ''), 'Cobertura'),
              nullif(m -> 'nova_cobertura' ->> 'lmi', '')::numeric, nullif(m -> 'nova_cobertura' ->> 'franquia', ''),
              nullif(m -> 'nova_cobertura' ->> 'premio', '')::numeric, e.id, nullif(m ->> 'cobertura_id', '')::uuid);
    end if;
  end if;

  if e.tipo = 'alteracao_vigencia' and m ? 'fim_vigencia' then
    select fim_vigencia into v_antigo_fim from public.apolices where id = e.apolice_id;
    update public.apolices set fim_vigencia = (m ->> 'fim_vigencia')::date where id = e.apolice_id;
    m := m || jsonb_build_object('fim_vigencia_anterior', v_antigo_fim);
  end if;

  if e.tipo = 'cancelamento' then
    update public.apolices set cancelada_em = coalesce(nullif(m ->> 'data_cancelamento', '')::date, e.inicio_efeito, current_date)
     where id = e.apolice_id;
  end if;

  update public.endossos set aplicado_em = now(), mudancas = m where id = e.id;
end;
$$;
revoke all on function public.aplicar_endosso(uuid) from public, anon;
grant execute on function public.aplicar_endosso(uuid) to authenticated;

-- =====================================================================================
-- Busca de apólices (lista e Ctrl+K): número da apólice/proposta, cliente ou placa.
-- p_vencimento: 'proximos30' | 'proximos60' | 'vencidas' | null
-- =====================================================================================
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
  order by b.fim_vigencia desc, b.cliente_nome
  limit least(greatest(p_limite, 1), 200) offset greatest(p_deslocamento, 0);
$$;
revoke all on function public.buscar_apolices(text, text, uuid, uuid, uuid, text, uuid, int, int) from public, anon;
grant execute on function public.buscar_apolices(text, text, uuid, uuid, uuid, text, uuid, int, int) to authenticated;

-- Histórico do cliente passa a mostrar apólices.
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
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos', 'apolices')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

-- Histórico da apólice: alterações na apólice, itens, coberturas, endossos, averbações e corretores.
create or replace function public.historico_apolice(p_apolice_id uuid)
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
  where seguranca.pode_ver_cliente(seguranca.cliente_da_apolice(p_apolice_id))
    and (
      (a.tabela = 'apolices' and a.registro_id = p_apolice_id::text)
      or (a.tabela in ('apolice_corretores', 'endossos', 'itens_apolice', 'coberturas', 'averbacoes')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'apolice_id' = p_apolice_id::text)
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;
revoke all on function public.historico_apolice(uuid) from public, anon;
grant execute on function public.historico_apolice(uuid) to authenticated;
