-- Módulo 20 — Linha financeira: consórcios, crédito com garantia (imóvel/veículo) e financiamentos.
-- Instituições e produtos são cadastrados pelos usuários. A comissão de cada produto é um percentual
-- sobre o valor da carta (consórcio) OU sobre o valor liberado (crédito/financiamento), paga em 1 ou
-- mais meses. Como nas apólices, a corretora recebe só a parte dela (percentual do parceiro à parte).

create table public.instituicoes_financeiras (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  tipo text not null default 'banco'
    check (tipo in ('administradora_consorcio', 'banco', 'financeira', 'fintech', 'cooperativa', 'outro')),
  cnpj text check (cnpj ~ '^[0-9A-Z]{14}$'),
  site text check (length(site) <= 200),
  portal text check (length(portal) <= 200),
  contato_nome text check (length(contato_nome) <= 120),
  contato_telefone text check (length(contato_telefone) <= 30),
  contato_email text check (length(contato_email) <= 160),
  ativa boolean not null default true,
  observacoes text check (length(observacoes) <= 2000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index instituicoes_financeiras_nome on public.instituicoes_financeiras (lower(nome));

create table public.produtos_financeiros (
  id uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null references public.instituicoes_financeiras (id) on delete restrict,
  nome text not null check (length(trim(nome)) between 2 and 120),
  modalidade text not null check (modalidade in (
    'consorcio', 'credito_garantia_imovel', 'credito_garantia_veiculo', 'financiamento_imovel', 'financiamento_veiculo', 'outro')),
  bem text check (bem in ('imovel', 'veiculo', 'pesado', 'servico', 'outro')),
  base_comissao text not null check (base_comissao in ('carta', 'liberado')),
  percentual_comissao numeric(6, 3) check (percentual_comissao between 0 and 100),
  meses_comissao int not null default 1 check (meses_comissao between 1 and 60),
  recebimento text not null default 'via_uniforte' check (recebimento in ('via_uniforte', 'direto_instituicao')),
  ativo boolean not null default true,
  observacoes text check (length(observacoes) <= 2000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index produtos_financeiros_unico on public.produtos_financeiros (instituicao_id, lower(nome));
comment on column public.produtos_financeiros.base_comissao is 'carta = % sobre o valor da carta; liberado = % sobre o valor liberado.';
comment on column public.produtos_financeiros.meses_comissao is 'Em quantos meses a comissão é paga (dividida em partes iguais).';

create table public.operacoes_financeiras (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  produto_id uuid not null references public.produtos_financeiros (id) on delete restrict,
  etapa text not null default 'simulacao' check (etapa in (
    'simulacao', 'documentacao', 'em_analise', 'aprovada', 'contratada', 'contemplada', 'liberada', 'recusada', 'cancelada')),
  valor_carta numeric(14, 2) check (valor_carta >= 0),
  valor_solicitado numeric(14, 2) check (valor_solicitado >= 0),
  valor_liberado numeric(14, 2) check (valor_liberado >= 0),
  prazo_meses int check (prazo_meses between 1 and 600),
  valor_parcela numeric(14, 2) check (valor_parcela >= 0),
  taxa numeric(7, 4) check (taxa between 0 and 100),
  grupo text check (length(grupo) <= 30),
  cota text check (length(cota) <= 30),
  numero_contrato text check (length(numero_contrato) <= 60),
  data_contratacao date,
  data_liberacao date,
  bem_id uuid references public.bens (id) on delete set null,
  garantia text check (length(garantia) <= 300),
  base_comissao text not null check (base_comissao in ('carta', 'liberado')),
  percentual_comissao numeric(6, 3) check (percentual_comissao between 0 and 100),
  meses_comissao int not null default 1 check (meses_comissao between 1 and 60),
  recebimento text not null default 'via_uniforte' check (recebimento in ('via_uniforte', 'direto_instituicao')),
  percentual_parceiro numeric(5, 2) not null default 0 check (percentual_parceiro between 0 and 100),
  motivo text check (length(motivo) <= 300),
  observacoes text check (length(observacoes) <= 3000),
  concluida_em timestamptz,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index operacoes_financeiras_cliente_idx on public.operacoes_financeiras (cliente_id);
create index operacoes_financeiras_produto_idx on public.operacoes_financeiras (produto_id);
create index operacoes_financeiras_etapa_idx on public.operacoes_financeiras (etapa);
comment on table public.operacoes_financeiras is 'Consórcios, créditos e financiamentos vendidos. Valores e comissão copiados do produto e editáveis.';
comment on column public.operacoes_financeiras.taxa is 'Consórcio: taxa de administração total (%). Crédito/financiamento: juros ao mês (%).';

create table public.operacao_corretores (
  operacao_id uuid not null references public.operacoes_financeiras (id) on delete cascade,
  corretor_id uuid not null references public.perfis (id) on delete restrict,
  percentual numeric(5, 2) not null check (percentual > 0 and percentual <= 100),
  primary key (operacao_id, corretor_id)
);
create index operacao_corretores_corretor_idx on public.operacao_corretores (corretor_id);

create table public.comissoes_credito (
  id uuid primary key default gen_random_uuid(),
  operacao_id uuid not null references public.operacoes_financeiras (id) on delete cascade,
  numero int not null default 1,
  competencia date not null check (extract(day from competencia) = 1),
  valor_base numeric(14, 2) not null default 0,
  percentual numeric(6, 3),
  valor_bruto numeric(14, 2) not null,
  percentual_parceiro numeric(5, 2) not null default 0 check (percentual_parceiro between 0 and 100),
  valor_parceiro numeric(14, 2) generated always as (round(valor_bruto * percentual_parceiro / 100, 2)) stored,
  valor_corretora numeric(14, 2) generated always as (valor_bruto - round(valor_bruto * percentual_parceiro / 100, 2)) stored,
  recebimento text not null default 'via_uniforte' check (recebimento in ('via_uniforte', 'direto_instituicao')),
  status text not null default 'prevista' check (status in ('prevista', 'recebida', 'divergente', 'cancelada')),
  valor_recebido numeric(14, 2),
  data_recebimento date,
  diferenca numeric(14, 2) generated always as (
    case when valor_recebido is null then null
         else valor_recebido - (valor_bruto - round(valor_bruto * percentual_parceiro / 100, 2)) end) stored,
  ajuste_manual boolean not null default false,
  observacoes text check (length(observacoes) <= 1000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (operacao_id, numero)
);
create index comissoes_credito_competencia_idx on public.comissoes_credito (competencia);
comment on table public.comissoes_credito is 'Comissão prevista × recebida da linha financeira (mesma lógica das comissões de seguro).';

create table public.comissao_credito_corretores (
  comissao_id uuid not null references public.comissoes_credito (id) on delete cascade,
  corretor_id uuid not null references public.perfis (id) on delete restrict,
  percentual numeric(5, 2) not null,
  valor numeric(14, 2) not null,
  primary key (comissao_id, corretor_id)
);
create index comissao_credito_corretores_corretor_idx on public.comissao_credito_corretores (corretor_id);

-- Documentos podem ficar ligados a uma operação (simulação, contrato, extrato do consórcio...).
alter table public.documentos add column operacao_id uuid references public.operacoes_financeiras (id) on delete set null;
create index documentos_operacao_idx on public.documentos (operacao_id) where operacao_id is not null;

-- =====================================================================================
-- Regras
-- =====================================================================================
-- Ao criar: copia base, percentual, meses e recebimento do produto (se não vierem). Concluída = data.
create or replace function seguranca.ajustar_operacao()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p public.produtos_financeiros%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into p from public.produtos_financeiros where id = new.produto_id;
    new.base_comissao := coalesce(new.base_comissao, p.base_comissao);
    new.percentual_comissao := coalesce(new.percentual_comissao, p.percentual_comissao);
  end if;
  if new.etapa in ('contratada', 'contemplada', 'liberada', 'recusada', 'cancelada') then
    if tg_op = 'INSERT' or old.etapa is distinct from new.etapa then
      new.concluida_em := coalesce(new.concluida_em, now());
    end if;
  else
    new.concluida_em := null;
  end if;
  if new.etapa in ('contratada', 'contemplada', 'liberada') and new.data_contratacao is null then
    new.data_contratacao := (now() at time zone 'America/Sao_Paulo')::date;
  end if;
  if new.etapa = 'liberada' and new.data_liberacao is null then
    new.data_liberacao := (now() at time zone 'America/Sao_Paulo')::date;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_operacao() from public, anon;
create trigger operacoes_financeiras_ajustar before insert or update on public.operacoes_financeiras
  for each row execute function seguranca.ajustar_operacao();

-- Comissão prevista/recebida/divergente (igual às comissões de seguro).
create or replace function seguranca.ajustar_comissao_credito()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_esperado numeric;
begin
  if tg_op = 'UPDATE' and current_user = 'authenticated'
     and (new.valor_bruto, new.percentual_parceiro) is distinct from (old.valor_bruto, old.percentual_parceiro) then
    new.ajuste_manual := true;
  end if;
  if new.status <> 'cancelada' then
    if new.valor_recebido is null then
      new.status := 'prevista';
      new.data_recebimento := null;
    else
      v_esperado := new.valor_bruto - round(new.valor_bruto * new.percentual_parceiro / 100, 2);
      new.status := case when abs(new.valor_recebido - v_esperado) <= 0.05 then 'recebida' else 'divergente' end;
      new.data_recebimento := coalesce(new.data_recebimento, (now() at time zone 'America/Sao_Paulo')::date);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_comissao_credito() from public, anon;
create trigger comissoes_credito_ajustar before insert or update on public.comissoes_credito
  for each row execute function seguranca.ajustar_comissao_credito();

-- Rateio entre os corretores da operação (centavos acertados no de maior percentual).
create or replace function seguranca.ratear_comissao_credito(p_comissao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comissoes_credito%rowtype;
  v_soma numeric;
  v_primeiro uuid;
begin
  select * into c from public.comissoes_credito where id = p_comissao;
  if not found then return; end if;
  delete from public.comissao_credito_corretores where comissao_id = p_comissao;
  insert into public.comissao_credito_corretores (comissao_id, corretor_id, percentual, valor)
  select p_comissao, oc.corretor_id, oc.percentual, round(c.valor_corretora * oc.percentual / 100, 2)
    from public.operacao_corretores oc where oc.operacao_id = c.operacao_id;
  select sum(valor) into v_soma from public.comissao_credito_corretores where comissao_id = p_comissao;
  select corretor_id into v_primeiro from public.comissao_credito_corretores where comissao_id = p_comissao
   order by percentual desc, corretor_id limit 1;
  if v_primeiro is not null and v_soma is distinct from c.valor_corretora then
    update public.comissao_credito_corretores set valor = valor + (c.valor_corretora - v_soma)
     where comissao_id = p_comissao and corretor_id = v_primeiro;
  end if;
end;
$$;
revoke all on function seguranca.ratear_comissao_credito(uuid) from public, anon, authenticated;

create or replace function seguranca.ratear_apos_comissao_credito()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or (new.valor_bruto, new.percentual_parceiro) is distinct from (old.valor_bruto, old.percentual_parceiro) then
    perform seguranca.ratear_comissao_credito(new.id);
  end if;
  return null;
end;
$$;
revoke all on function seguranca.ratear_apos_comissao_credito() from public, anon;
create trigger comissoes_credito_ratear after insert or update on public.comissoes_credito
  for each row execute function seguranca.ratear_apos_comissao_credito();

-- Gera (ou refaz) as comissões da operação.
-- Consórcio: base = carta, a partir da contratação. Crédito/financiamento: base = liberado, a partir
-- da liberação. Base conforme o produto (carta ou liberado). Só refaz enquanto nenhuma parte foi
-- recebida nem ajustada à mão. Recusada/cancelada: cancela as previstas.
create or replace function seguranca.sincronizar_comissoes_operacao(p_operacao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.operacoes_financeiras%rowtype;
  v_base numeric;
  v_inicio date;
  v_total numeric;
  v_parte numeric;
  i int;
begin
  select * into o from public.operacoes_financeiras where id = p_operacao;
  if not found then return; end if;

  if o.etapa in ('recusada', 'cancelada') then
    update public.comissoes_credito set status = 'cancelada' where operacao_id = p_operacao and status = 'prevista';
    return;
  end if;

  v_base := case o.base_comissao when 'carta' then o.valor_carta else o.valor_liberado end;
  v_inicio := case o.base_comissao when 'carta' then o.data_contratacao else coalesce(o.data_liberacao, o.data_contratacao) end;
  -- Comissão nasce quando a venda se concretiza: consórcio contratado; crédito liberado.
  if not ((o.base_comissao = 'carta' and o.etapa in ('contratada', 'contemplada', 'liberada'))
          or (o.base_comissao = 'liberado' and o.etapa = 'liberada'))
     or v_base is null or v_base = 0 or o.percentual_comissao is null or v_inicio is null then
    -- Voltou de etapa ou sem dados: apaga as previstas geradas (nada recebido/ajustado).
    if not exists (select 1 from public.comissoes_credito where operacao_id = p_operacao and (status in ('recebida', 'divergente') or ajuste_manual)) then
      delete from public.comissoes_credito where operacao_id = p_operacao;
    end if;
    return;
  end if;

  if exists (select 1 from public.comissoes_credito where operacao_id = p_operacao and (status in ('recebida', 'divergente') or ajuste_manual)) then
    -- Já tem parte recebida ou ajustada: não refaz; só acompanha parceiro e recebimento nas previstas.
    update public.comissoes_credito set percentual_parceiro = o.percentual_parceiro, recebimento = o.recebimento
     where operacao_id = p_operacao and status = 'prevista' and not ajuste_manual;
    return;
  end if;

  delete from public.comissoes_credito where operacao_id = p_operacao;
  v_total := round(v_base * o.percentual_comissao / 100, 2);
  v_parte := round(v_total / o.meses_comissao, 2);
  for i in 1 .. o.meses_comissao loop
    insert into public.comissoes_credito (operacao_id, numero, competencia, valor_base, percentual, valor_bruto,
                                          percentual_parceiro, recebimento)
    values (p_operacao, i, (date_trunc('month', v_inicio) + make_interval(months => i - 1))::date, v_base,
            o.percentual_comissao,
            case when i = o.meses_comissao then v_total - v_parte * (o.meses_comissao - 1) else v_parte end,
            o.percentual_parceiro, o.recebimento);
  end loop;
end;
$$;
revoke all on function seguranca.sincronizar_comissoes_operacao(uuid) from public, anon, authenticated;

create or replace function seguranca.comissoes_apos_operacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or (new.etapa, new.valor_carta, new.valor_liberado, new.base_comissao, new.percentual_comissao,
                          new.meses_comissao, new.data_contratacao, new.data_liberacao, new.percentual_parceiro, new.recebimento)
                         is distinct from
                         (old.etapa, old.valor_carta, old.valor_liberado, old.base_comissao, old.percentual_comissao,
                          old.meses_comissao, old.data_contratacao, old.data_liberacao, old.percentual_parceiro, old.recebimento) then
    perform seguranca.sincronizar_comissoes_operacao(new.id);
  end if;
  return null;
end;
$$;
revoke all on function seguranca.comissoes_apos_operacao() from public, anon;
create trigger operacoes_financeiras_comissoes after insert or update on public.operacoes_financeiras
  for each row execute function seguranca.comissoes_apos_operacao();

-- Divisão entre corretores mudou: refaz o rateio das comissões ainda previstas.
create or replace function seguranca.ratear_apos_divisao_operacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in select id from public.comissoes_credito
            where operacao_id = coalesce(new.operacao_id, old.operacao_id) and status = 'prevista' loop
    perform seguranca.ratear_comissao_credito(r.id);
  end loop;
  return null;
end;
$$;
revoke all on function seguranca.ratear_apos_divisao_operacao() from public, anon;
create trigger operacao_corretores_ratear after insert or update or delete on public.operacao_corretores
  for each row execute function seguranca.ratear_apos_divisao_operacao();

-- Salva a operação e a divisão entre corretores numa transação (soma = 100%).
create or replace function public.salvar_operacao(p_id uuid, p_dados jsonb, p_corretores jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_soma numeric;
begin
  select coalesce(sum((c ->> 'percentual')::numeric), 0) into v_soma from jsonb_array_elements(p_corretores) c;
  if jsonb_array_length(p_corretores) = 0 or abs(v_soma - 100) > 0.01 then
    raise exception 'A divisão entre corretores precisa somar 100%%.' using errcode = '23514';
  end if;

  if p_id is null then
    insert into public.operacoes_financeiras (
      cliente_id, produto_id, etapa, valor_carta, valor_solicitado, valor_liberado, prazo_meses, valor_parcela, taxa,
      grupo, cota, numero_contrato, data_contratacao, data_liberacao, bem_id, garantia, base_comissao,
      percentual_comissao, meses_comissao, recebimento, percentual_parceiro, motivo, observacoes)
    select (p_dados ->> 'cliente_id')::uuid, (p_dados ->> 'produto_id')::uuid, coalesce(p_dados ->> 'etapa', 'simulacao'),
           (p_dados ->> 'valor_carta')::numeric, (p_dados ->> 'valor_solicitado')::numeric, (p_dados ->> 'valor_liberado')::numeric,
           (p_dados ->> 'prazo_meses')::int, (p_dados ->> 'valor_parcela')::numeric, (p_dados ->> 'taxa')::numeric,
           p_dados ->> 'grupo', p_dados ->> 'cota', p_dados ->> 'numero_contrato',
           (p_dados ->> 'data_contratacao')::date, (p_dados ->> 'data_liberacao')::date, (p_dados ->> 'bem_id')::uuid,
           p_dados ->> 'garantia', p_dados ->> 'base_comissao', (p_dados ->> 'percentual_comissao')::numeric,
           coalesce((p_dados ->> 'meses_comissao')::int, 1), coalesce(p_dados ->> 'recebimento', 'via_uniforte'),
           coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0), p_dados ->> 'motivo', p_dados ->> 'observacoes'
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
      motivo = p_dados ->> 'motivo', observacoes = p_dados ->> 'observacoes'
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

-- =====================================================================================
-- RLS
-- =====================================================================================
create or replace function seguranca.cliente_da_operacao(p_operacao uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cliente_id from public.operacoes_financeiras where id = p_operacao;
$$;
revoke all on function seguranca.cliente_da_operacao(uuid) from public, anon;
grant execute on function seguranca.cliente_da_operacao(uuid) to authenticated;

create or replace function seguranca.cliente_da_comissao_credito(p_comissao uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select o.cliente_id from public.comissoes_credito k join public.operacoes_financeiras o on o.id = k.operacao_id
   where k.id = p_comissao;
$$;
revoke all on function seguranca.cliente_da_comissao_credito(uuid) from public, anon;
grant execute on function seguranca.cliente_da_comissao_credito(uuid) to authenticated;

alter table public.instituicoes_financeiras enable row level security;
create policy "instituicoes_financeiras: usuários ativos leem" on public.instituicoes_financeiras
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "instituicoes_financeiras: usuários ativos inserem" on public.instituicoes_financeiras
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "instituicoes_financeiras: usuários ativos alteram" on public.instituicoes_financeiras
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "instituicoes_financeiras: admin exclui" on public.instituicoes_financeiras
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.produtos_financeiros enable row level security;
create policy "produtos_financeiros: usuários ativos leem" on public.produtos_financeiros
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "produtos_financeiros: usuários ativos inserem" on public.produtos_financeiros
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "produtos_financeiros: usuários ativos alteram" on public.produtos_financeiros
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "produtos_financeiros: admin exclui" on public.produtos_financeiros
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.operacoes_financeiras enable row level security;
create policy "operacoes_financeiras: quem vê o cliente lê" on public.operacoes_financeiras
  for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "operacoes_financeiras: quem edita o cliente insere" on public.operacoes_financeiras
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "operacoes_financeiras: quem edita o cliente altera" on public.operacoes_financeiras
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_id))) with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "operacoes_financeiras: admin exclui" on public.operacoes_financeiras
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.operacao_corretores enable row level security;
create policy "operacao_corretores: quem vê o cliente lê" on public.operacao_corretores
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_operacao(operacao_id))));
create policy "operacao_corretores: quem edita o cliente insere" on public.operacao_corretores
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_operacao(operacao_id))));
create policy "operacao_corretores: quem edita o cliente altera" on public.operacao_corretores
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_operacao(operacao_id))))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_operacao(operacao_id))));
create policy "operacao_corretores: quem edita o cliente exclui" on public.operacao_corretores
  for delete to authenticated using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_operacao(operacao_id))));

alter table public.comissoes_credito enable row level security;
create policy "comissoes_credito: quem vê o cliente lê" on public.comissoes_credito
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_operacao(operacao_id))));
create policy "comissoes_credito: quem edita o cliente altera" on public.comissoes_credito
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_operacao(operacao_id))))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_operacao(operacao_id))));
create policy "comissoes_credito: admin exclui" on public.comissoes_credito
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.comissao_credito_corretores enable row level security;
create policy "comissao_credito_corretores: quem vê o cliente lê" on public.comissao_credito_corretores
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_comissao_credito(comissao_id))));

do $$
declare
  t text;
begin
  foreach t in array array['instituicoes_financeiras', 'produtos_financeiros', 'operacoes_financeiras', 'comissoes_credito'] loop
    execute format('create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
    execute format('create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;
create trigger operacao_corretores_auditoria after insert or update or delete on public.operacao_corretores
  for each row execute function seguranca.registrar_auditoria();

-- =====================================================================================
-- Consultas
-- =====================================================================================
create or replace function public.buscar_operacoes(
  p_etapa text default null,       -- uma etapa, 'abertas' ou 'concluidas'
  p_modalidade text default null,
  p_instituicao uuid default null,
  p_corretor uuid default null,
  p_cliente uuid default null,
  p_termo text default null,
  p_limite int default 500
)
returns table (
  id uuid, cliente_id uuid, cliente_nome text, produto text, modalidade text, instituicao text, etapa text,
  valor_carta numeric, valor_liberado numeric, valor_solicitado numeric, base_comissao text, percentual_comissao numeric,
  comissao_total numeric, comissao_recebida numeric, numero_contrato text, grupo text, cota text,
  data_contratacao date, criado_em timestamptz, corretores jsonb
)
language sql
stable
set search_path = ''
as $$
  select o.id, c.id, c.nome, p.nome, p.modalidade, i.nome, o.etapa, o.valor_carta, o.valor_liberado, o.valor_solicitado,
         o.base_comissao, o.percentual_comissao,
         (select coalesce(sum(k.valor_corretora), 0) from public.comissoes_credito k where k.operacao_id = o.id and k.status <> 'cancelada'),
         (select coalesce(sum(k.valor_recebido), 0) from public.comissoes_credito k where k.operacao_id = o.id and k.status in ('recebida', 'divergente')),
         o.numero_contrato, o.grupo, o.cota, o.data_contratacao, o.criado_em,
         coalesce((select jsonb_agg(jsonb_build_object('id', pf.id, 'nome', pf.nome, 'percentual', oc.percentual) order by oc.percentual desc)
                     from public.operacao_corretores oc join public.perfis pf on pf.id = oc.corretor_id
                    where oc.operacao_id = o.id), '[]'::jsonb)
    from public.operacoes_financeiras o
    join public.clientes c on c.id = o.cliente_id
    join public.produtos_financeiros p on p.id = o.produto_id
    join public.instituicoes_financeiras i on i.id = p.instituicao_id
   where (p_etapa is null or o.etapa = p_etapa
          or (p_etapa = 'abertas' and o.etapa in ('simulacao', 'documentacao', 'em_analise', 'aprovada'))
          or (p_etapa = 'concluidas' and o.etapa in ('contratada', 'contemplada', 'liberada', 'recusada', 'cancelada')))
     and (p_modalidade is null or p.modalidade = p_modalidade)
     and (p_instituicao is null or p.instituicao_id = p_instituicao)
     and (p_corretor is null or exists (select 1 from public.operacao_corretores oc where oc.operacao_id = o.id and oc.corretor_id = p_corretor))
     and (p_cliente is null or o.cliente_id = p_cliente)
     and (nullif(trim(coalesce(p_termo, '')), '') is null
          or lower(c.nome) like '%' || lower(trim(p_termo)) || '%'
          or lower(coalesce(o.numero_contrato, '')) like '%' || lower(trim(p_termo)) || '%'
          or lower(coalesce(o.grupo, '') || '/' || coalesce(o.cota, '')) like '%' || lower(trim(p_termo)) || '%')
   order by o.criado_em desc
   limit least(greatest(p_limite, 1), 2000);
$$;
revoke all on function public.buscar_operacoes(text, text, uuid, uuid, uuid, text, int) from public, anon;
grant execute on function public.buscar_operacoes(text, text, uuid, uuid, uuid, text, int) to authenticated;

create or replace function public.indicadores_credito(p_mes date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with mes as (select date_trunc('month', p_mes)::date as m)
  select jsonb_build_object(
    'em_andamento', (select count(*) from public.operacoes_financeiras where etapa in ('simulacao', 'documentacao', 'em_analise', 'aprovada')),
    'valor_andamento', (select coalesce(sum(coalesce(valor_carta, valor_solicitado, 0)), 0) from public.operacoes_financeiras
                         where etapa in ('simulacao', 'documentacao', 'em_analise', 'aprovada')),
    'fechadas_mes', (select count(*) from public.operacoes_financeiras, mes
                      where etapa in ('contratada', 'contemplada', 'liberada') and date_trunc('month', data_contratacao) = mes.m),
    'volume_mes', (select coalesce(sum(case base_comissao when 'carta' then valor_carta else valor_liberado end), 0)
                     from public.operacoes_financeiras, mes
                    where etapa in ('contratada', 'contemplada', 'liberada') and date_trunc('month', data_contratacao) = mes.m),
    'comissao_prevista', (select coalesce(sum(valor_corretora), 0) from public.comissoes_credito, mes where competencia = mes.m and status <> 'cancelada'),
    'comissao_recebida', (select coalesce(sum(valor_recebido), 0) from public.comissoes_credito, mes where competencia = mes.m and status in ('recebida', 'divergente')),
    'comissao_atrasada', (select count(*) from public.comissoes_credito, mes where competencia < mes.m and status = 'prevista'));
$$;
revoke all on function public.indicadores_credito(date) from public, anon;
grant execute on function public.indicadores_credito(date) to authenticated;

-- Extrato do corretor passa a incluir a linha financeira (origem 'credito'; apolice_id nulo).
drop function public.extrato_corretor(date, uuid);
create function public.extrato_corretor(p_mes date default null, p_corretor uuid default null)
returns table (
  comissao_id uuid, corretor_id uuid, corretor text, competencia date, cliente_nome text, apolice_id uuid,
  numero_apolice text, seguradora text, ramo text, tipo text, origem text, valor_bruto numeric, percentual numeric,
  valor numeric, status text, data_recebimento date, operacao_id uuid
)
language sql
stable
set search_path = ''
as $$
  select * from (
    select k.id, p.id, p.nome, k.competencia, c.nome, a.id, coalesce(a.numero_apolice, a.numero_proposta), s.nome, r.nome,
           k.tipo, k.origem, k.valor_bruto, cc.percentual, cc.valor, k.status, k.data_recebimento, null::uuid
      from public.comissao_corretores cc
      join public.comissoes k on k.id = cc.comissao_id
      join public.perfis p on p.id = cc.corretor_id
      join public.apolices a on a.id = k.apolice_id
      join public.clientes c on c.id = a.cliente_id
      join public.seguradoras s on s.id = a.seguradora_id
      join public.ramos r on r.id = a.ramo_id
     where k.status <> 'cancelada'
       and (p_mes is null or k.competencia = date_trunc('month', p_mes)::date)
       and (p_corretor is null or cc.corretor_id = p_corretor)
    union all
    select k.id, p.id, p.nome, k.competencia, c.nome, null::uuid,
           coalesce(o.numero_contrato, nullif(concat_ws('/', o.grupo, o.cota), '')), i.nome, pr.nome,
           'comissao', 'credito', k.valor_bruto, cc.percentual, cc.valor, k.status, k.data_recebimento, o.id
      from public.comissao_credito_corretores cc
      join public.comissoes_credito k on k.id = cc.comissao_id
      join public.perfis p on p.id = cc.corretor_id
      join public.operacoes_financeiras o on o.id = k.operacao_id
      join public.clientes c on c.id = o.cliente_id
      join public.produtos_financeiros pr on pr.id = o.produto_id
      join public.instituicoes_financeiras i on i.id = pr.instituicao_id
     where k.status <> 'cancelada'
       and (p_mes is null or k.competencia = date_trunc('month', p_mes)::date)
       and (p_corretor is null or cc.corretor_id = p_corretor)
  ) x
  order by 3, 4, 5
  limit 3000;
$$;
revoke all on function public.extrato_corretor(date, uuid) from public, anon;
grant execute on function public.extrato_corretor(date, uuid) to authenticated;

-- Histórico do cliente passa a mostrar a linha financeira.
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
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos', 'apolices', 'oportunidades',
                       'operacoes_financeiras')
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
