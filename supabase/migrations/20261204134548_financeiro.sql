-- Módulo 8 — Financeiro: parcelas do cliente, comissões (previstas × recebidas), estornos e
-- conferência de extratos/mapas de comissão.
--
-- Regra de ouro: prêmio (dinheiro do cliente para a seguradora) e comissão (receita da corretora)
-- são fluxos SEPARADOS. A corretora não recebe o prêmio; só acompanha o pagamento.
--
-- parcelas              : parcelas do cliente (apólice, endosso ou fatura de averbação)
-- comissoes             : comissão prevista/recebida por apólice, parcela, endosso ou averbação; estornos
-- comissao_corretores   : rateio de cada comissão entre os corretores (parte do parceiro fica na comissão)
-- modelos_importacao    : mapeamento de colunas salvo por modelo (seguradora X ou Mapa da Uniforte)
-- importacoes_comissao  : cada arquivo importado; importacao_linhas: linhas e com o que casaram
--
-- A corretora recebe sempre só a parte dela (via Uniforte ou direto da seguradora): o esperado é
-- `valor_corretora` = comissão bruta − parte do parceiro.

-- =====================================================================================
-- Apólice: como e quando a comissão chega
-- =====================================================================================
alter table public.apolices
  add column comissao_recebimento text not null default 'via_uniforte'
    check (comissao_recebimento in ('via_uniforte', 'direto_seguradora')),
  add column comissao_pagamento text not null default 'a_vista'
    check (comissao_pagamento in ('a_vista', 'parcelada'));
comment on column public.apolices.comissao_recebimento is 'via_uniforte (Mapa de Comissão) ou direto_seguradora (extrato da seguradora).';
comment on column public.apolices.comissao_pagamento is 'a_vista (uma comissão) ou parcelada (uma por parcela do cliente).';

create or replace function seguranca.normalizar_numero(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(ltrim(regexp_replace(upper(coalesce(p, '')), '[^0-9A-Z]', '', 'g'), '0'), '');
$$;

-- =====================================================================================
-- Parcelas
-- =====================================================================================
create table public.parcelas (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  endosso_id uuid references public.endossos (id) on delete cascade,
  averbacao_id uuid unique references public.averbacoes (id) on delete cascade,
  numero int not null check (numero between 1 and 99),
  vencimento date not null,
  valor numeric(14, 2) not null check (valor >= 0),
  status text not null default 'a_vencer' check (status in ('a_vencer', 'atrasada', 'paga', 'cancelada')),
  data_pagamento date,
  editada boolean not null default false,
  observacoes text check (length(observacoes) <= 1000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (status <> 'paga' or data_pagamento is not null),
  check (endosso_id is null or averbacao_id is null)
);
create unique index parcelas_numero_unico on public.parcelas
  (apolice_id, coalesce(endosso_id, '00000000-0000-0000-0000-000000000000'::uuid), numero) where averbacao_id is null;
create index parcelas_vencimento_idx on public.parcelas (vencimento) where status in ('a_vencer', 'atrasada');
create index parcelas_apolice_idx on public.parcelas (apolice_id);
comment on table public.parcelas is 'Parcelas que o cliente paga à seguradora (prêmio). Status atrasada é marcado pela rotina diária.';

-- Atrasada x a vencer acompanha a data; paga exige data; quem edita à mão marca "editada".
create or replace function seguranca.ajustar_parcela()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if new.status in ('a_vencer', 'atrasada') then
    new.status := case when new.vencimento < v_hoje then 'atrasada' else 'a_vencer' end;
    new.data_pagamento := null;
  end if;
  if new.status = 'paga' and new.data_pagamento is null then
    new.data_pagamento := v_hoje;
  end if;
  if tg_op = 'UPDATE' and current_user = 'authenticated'
     and (new.vencimento, new.valor) is distinct from (old.vencimento, old.valor) then
    new.editada := true;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_parcela() from public, anon;
create trigger parcelas_ajustar before insert or update on public.parcelas
  for each row execute function seguranca.ajustar_parcela();

-- =====================================================================================
-- Comissões
-- =====================================================================================
create table public.comissoes (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete cascade,
  endosso_id uuid references public.endossos (id) on delete cascade,
  averbacao_id uuid references public.averbacoes (id) on delete cascade,
  parcela_id uuid references public.parcelas (id) on delete set null,
  origem text not null check (origem in ('apolice', 'endosso', 'averbacao')),
  tipo text not null default 'comissao' check (tipo in ('comissao', 'estorno')),
  numero int not null default 1,
  competencia date not null check (extract(day from competencia) = 1),
  valor_base numeric(14, 2) not null default 0,
  percentual numeric(5, 2),
  valor_bruto numeric(14, 2) not null,
  percentual_parceiro numeric(5, 2) not null default 0 check (percentual_parceiro between 0 and 100),
  valor_parceiro numeric(14, 2) generated always as (round(valor_bruto * percentual_parceiro / 100, 2)) stored,
  valor_corretora numeric(14, 2) generated always as (valor_bruto - round(valor_bruto * percentual_parceiro / 100, 2)) stored,
  recebimento text not null default 'via_uniforte' check (recebimento in ('via_uniforte', 'direto_seguradora')),
  status text not null default 'prevista' check (status in ('prevista', 'recebida', 'divergente', 'cancelada')),
  valor_recebido numeric(14, 2),
  data_recebimento date,
  diferenca numeric(14, 2) generated always as (
    case when valor_recebido is null then null
         else valor_recebido - (valor_bruto - round(valor_bruto * percentual_parceiro / 100, 2)) end) stored,
  ajuste_manual boolean not null default false,
  metodo_estorno text check (metodo_estorno in ('pro_rata', 'parcelas_nao_pagas', 'valor')),
  observacoes text check (length(observacoes) <= 1000),
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((tipo = 'estorno') = (valor_bruto < 0) or valor_bruto = 0)
);
create unique index comissoes_apolice_numero on public.comissoes (apolice_id, numero) where origem = 'apolice' and tipo = 'comissao';
create unique index comissoes_endosso_unico on public.comissoes (endosso_id) where origem = 'endosso';
create unique index comissoes_averbacao_unico on public.comissoes (averbacao_id) where origem = 'averbacao';
create index comissoes_competencia_idx on public.comissoes (competencia);
create index comissoes_status_idx on public.comissoes (status);
create index comissoes_apolice_idx on public.comissoes (apolice_id);
comment on table public.comissoes is 'Comissão prevista × recebida. valor_corretora = o que a corretora espera receber (sem a parte do parceiro).';

create table public.comissao_corretores (
  comissao_id uuid not null references public.comissoes (id) on delete cascade,
  corretor_id uuid not null references public.perfis (id) on delete restrict,
  percentual numeric(5, 2) not null,
  valor numeric(14, 2) not null,
  primary key (comissao_id, corretor_id)
);
create index comissao_corretores_corretor_idx on public.comissao_corretores (corretor_id);

-- Recebido define recebida/divergente; mudar valor à mão marca ajuste manual (e fica na auditoria).
create or replace function seguranca.ajustar_comissao()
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
revoke all on function seguranca.ajustar_comissao() from public, anon;
create trigger comissoes_ajustar before insert or update on public.comissoes
  for each row execute function seguranca.ajustar_comissao();

-- Rateio entre os corretores da apólice (percentuais da divisão; centavos acertados no primeiro).
create or replace function seguranca.ratear_comissao(p_comissao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comissoes%rowtype;
  v_soma numeric;
  v_primeiro uuid;
begin
  select * into c from public.comissoes where id = p_comissao;
  if not found then return; end if;
  delete from public.comissao_corretores where comissao_id = p_comissao;
  insert into public.comissao_corretores (comissao_id, corretor_id, percentual, valor)
  select p_comissao, ac.corretor_id, ac.percentual, round(c.valor_bruto * ac.percentual / 100, 2)
    from public.apolice_corretores ac where ac.apolice_id = c.apolice_id;
  select sum(valor) into v_soma from public.comissao_corretores where comissao_id = p_comissao;
  select corretor_id into v_primeiro from public.comissao_corretores where comissao_id = p_comissao
   order by percentual desc, corretor_id limit 1;
  if v_primeiro is not null and v_soma is distinct from c.valor_corretora then
    update public.comissao_corretores set valor = valor + (c.valor_corretora - v_soma)
     where comissao_id = p_comissao and corretor_id = v_primeiro;
  end if;
end;
$$;
revoke all on function seguranca.ratear_comissao(uuid) from public, anon, authenticated;

create or replace function seguranca.ratear_apos_comissao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or (new.valor_bruto, new.percentual_parceiro) is distinct from (old.valor_bruto, old.percentual_parceiro) then
    perform seguranca.ratear_comissao(new.id);
  end if;
  return null;
end;
$$;
revoke all on function seguranca.ratear_apos_comissao() from public, anon;
create trigger comissoes_ratear after insert or update on public.comissoes
  for each row execute function seguranca.ratear_apos_comissao();

-- Divisão da apólice mudou: refaz o rateio das comissões ainda previstas.
create or replace function seguranca.ratear_apos_divisao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apolice uuid := coalesce(new.apolice_id, old.apolice_id);
  r record;
begin
  for r in select id from public.comissoes where apolice_id = v_apolice and status = 'prevista' loop
    perform seguranca.ratear_comissao(r.id);
  end loop;
  return null;
end;
$$;
revoke all on function seguranca.ratear_apos_divisao() from public, anon;
create trigger apolice_corretores_ratear after insert or update or delete on public.apolice_corretores
  for each row execute function seguranca.ratear_apos_divisao();

-- =====================================================================================
-- Geração de parcelas e comissões
-- =====================================================================================
-- Parcelas da apólice: divide o prêmio total em qtd_parcelas mensais a partir do 1º vencimento.
-- Não mexe se já houver parcela paga, ou parcela editada à mão (a menos que p_forcar).
create or replace function seguranca.gerar_parcelas_apolice(p_apolice uuid, p_forcar boolean, p_primeiro date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.apolices%rowtype;
  v_qtd int;
  v_parte numeric;
  i int;
begin
  select * into a from public.apolices where id = p_apolice;
  if not found or a.cancelada_em is not null then return 0; end if;
  if exists (select 1 from public.parcelas where apolice_id = p_apolice and endosso_id is null and averbacao_id is null and status = 'paga') then
    if p_forcar then
      raise exception 'Já existe parcela paga: ajuste as parcelas uma a uma.' using errcode = '23514';
    end if;
    return 0;
  end if;
  if not p_forcar and exists (select 1 from public.parcelas where apolice_id = p_apolice and endosso_id is null and averbacao_id is null and editada) then
    return 0;
  end if;

  delete from public.parcelas where apolice_id = p_apolice and endosso_id is null and averbacao_id is null;
  if a.premio_total <= 0 then return 0; end if;

  v_qtd := greatest(a.qtd_parcelas, 1);
  v_parte := round(a.premio_total / v_qtd, 2);
  for i in 1..v_qtd loop
    insert into public.parcelas (apolice_id, numero, vencimento, valor)
    values (p_apolice, i, (coalesce(p_primeiro, a.inicio_vigencia) + make_interval(months => i - 1))::date,
            case when i = 1 then a.premio_total - v_parte * (v_qtd - 1) else v_parte end);
  end loop;
  return v_qtd;
end;
$$;
revoke all on function seguranca.gerar_parcelas_apolice(uuid, boolean, date) from public, anon, authenticated;

-- Comissões da apólice (origem 'apolice', tipo 'comissao'): à vista = 1; parcelada = 1 por parcela.
-- Só atualiza as previstas sem ajuste manual; recebidas ficam como estão.
create or replace function seguranca.sincronizar_comissoes_apolice(p_apolice uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.apolices%rowtype;
  v_total_parcelas numeric;
  v_perc numeric;
  v_numeros int[] := '{}';
  d record;
begin
  select * into a from public.apolices where id = p_apolice;
  if not found or a.cancelada_em is not null then return; end if;
  if a.numero_apolice is null and a.emitida_em is null then
    -- Proposta ainda não emitida: sem comissão prevista.
    delete from public.comissoes
     where apolice_id = p_apolice and origem = 'apolice' and tipo = 'comissao' and status = 'prevista' and not ajuste_manual;
    return;
  end if;
  v_perc := coalesce(a.percentual_comissao, 0);

  select sum(valor) into v_total_parcelas from public.parcelas
   where apolice_id = p_apolice and endosso_id is null and averbacao_id is null and status <> 'cancelada';

  for d in
    with base as (
      select p.numero, p.id as parcela_id, date_trunc('month', p.vencimento)::date as competencia,
             round(a.premio_liquido * p.valor / v_total_parcelas, 2) as valor_base
        from public.parcelas p
       where a.comissao_pagamento = 'parcelada' and coalesce(v_total_parcelas, 0) > 0
         and p.apolice_id = p_apolice and p.endosso_id is null and p.averbacao_id is null and p.status <> 'cancelada'
      union all
      select 1, null::uuid, date_trunc('month', coalesce(a.emitida_em, a.inicio_vigencia))::date, a.premio_liquido
       where not (a.comissao_pagamento = 'parcelada' and coalesce(v_total_parcelas, 0) > 0)
    ),
    ajustada as (
      select numero, parcela_id, competencia,
             valor_base + case when numero = (select min(numero) from base)
                               then a.premio_liquido - (select sum(valor_base) from base) else 0 end as valor_base
        from base
    )
    select * from ajustada where round(valor_base * v_perc / 100, 2) <> 0
  loop
    v_numeros := v_numeros || d.numero;
    insert into public.comissoes (apolice_id, parcela_id, origem, tipo, numero, competencia, valor_base, percentual,
                                  valor_bruto, percentual_parceiro, recebimento, criado_por)
    values (p_apolice, d.parcela_id, 'apolice', 'comissao', d.numero, d.competencia, d.valor_base, v_perc,
            round(d.valor_base * v_perc / 100, 2), a.percentual_parceiro, a.comissao_recebimento, null)
    on conflict (apolice_id, numero) where origem = 'apolice' and tipo = 'comissao' do update
      set parcela_id = excluded.parcela_id, competencia = excluded.competencia, valor_base = excluded.valor_base,
          percentual = excluded.percentual, valor_bruto = excluded.valor_bruto,
          percentual_parceiro = excluded.percentual_parceiro, recebimento = excluded.recebimento
      where public.comissoes.status = 'prevista' and not public.comissoes.ajuste_manual;
  end loop;

  delete from public.comissoes
   where apolice_id = p_apolice and origem = 'apolice' and tipo = 'comissao' and status = 'prevista'
     and not ajuste_manual and not (numero = any (v_numeros));
end;
$$;
revoke all on function seguranca.sincronizar_comissoes_apolice(uuid) from public, anon, authenticated;

create or replace function seguranca.financeiro_apolice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
     or (old.premio_total, old.qtd_parcelas, old.inicio_vigencia)
        is distinct from (new.premio_total, new.qtd_parcelas, new.inicio_vigencia) then
    perform seguranca.gerar_parcelas_apolice(new.id, false, null);
  end if;
  if tg_op = 'INSERT'
     or (old.premio_total, old.premio_liquido, old.qtd_parcelas, old.inicio_vigencia, old.percentual_comissao,
         old.percentual_parceiro, old.comissao_pagamento, old.comissao_recebimento, old.emitida_em, old.numero_apolice)
        is distinct from
        (new.premio_total, new.premio_liquido, new.qtd_parcelas, new.inicio_vigencia, new.percentual_comissao,
         new.percentual_parceiro, new.comissao_pagamento, new.comissao_recebimento, new.emitida_em, new.numero_apolice) then
    perform seguranca.sincronizar_comissoes_apolice(new.id);
  end if;
  return null;
end;
$$;
revoke all on function seguranca.financeiro_apolice() from public, anon;
create trigger apolices_financeiro after insert or update on public.apolices
  for each row execute function seguranca.financeiro_apolice();

-- Parcela mudou à mão (valor, vencimento, cancelada): refaz comissões parceladas; fatura paga → averbação paga.
create or replace function seguranca.financeiro_parcela()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.parcelas%rowtype := coalesce(new, old);
begin
  if pg_trigger_depth() = 1 and p.endosso_id is null and p.averbacao_id is null
     and exists (select 1 from public.apolices where id = p.apolice_id and comissao_pagamento = 'parcelada') then
    perform seguranca.sincronizar_comissoes_apolice(p.apolice_id);
  end if;
  if tg_op = 'UPDATE' and pg_trigger_depth() = 1 and new.averbacao_id is not null
     and new.status is distinct from old.status then
    update public.averbacoes
       set status = case when new.status = 'paga' then 'paga' when new.status = 'cancelada' then 'cancelada' else 'faturada' end
     where id = new.averbacao_id;
  end if;
  return null;
end;
$$;
revoke all on function seguranca.financeiro_parcela() from public, anon;
create trigger parcelas_financeiro after insert or update or delete on public.parcelas
  for each row execute function seguranca.financeiro_parcela();

-- Endosso emitido: parcela da cobrança (se houver) e comissão do endosso (negativa = estorno).
create or replace function seguranca.financeiro_endosso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.apolices%rowtype;
  v_perc numeric;
  v_bruto numeric;
  v_comp date;
begin
  select * into a from public.apolices where id = new.apolice_id;
  if new.status <> 'emitido' then
    delete from public.parcelas where endosso_id = new.id and status <> 'paga';
    delete from public.comissoes where endosso_id = new.id and status = 'prevista' and not ajuste_manual;
    return null;
  end if;

  if new.premio_endosso + new.iof > 0
     and not exists (select 1 from public.parcelas where endosso_id = new.id) then
    insert into public.parcelas (apolice_id, endosso_id, numero, vencimento, valor)
    values (new.apolice_id, new.id, 1, coalesce(new.inicio_efeito, new.data_emissao, (now() at time zone 'America/Sao_Paulo')::date),
            new.premio_endosso + new.iof);
  end if;

  v_perc := coalesce(new.percentual_comissao, 0);
  v_bruto := round(new.premio_endosso * v_perc / 100, 2);
  v_comp := date_trunc('month', coalesce(new.data_emissao, new.inicio_efeito, (now() at time zone 'America/Sao_Paulo')::date))::date;
  if v_bruto = 0 then
    delete from public.comissoes where endosso_id = new.id and status = 'prevista' and not ajuste_manual;
  else
    insert into public.comissoes (apolice_id, endosso_id, origem, tipo, competencia, valor_base, percentual, valor_bruto,
                                  percentual_parceiro, recebimento, criado_por)
    values (new.apolice_id, new.id, 'endosso', case when v_bruto < 0 then 'estorno' else 'comissao' end, v_comp,
            new.premio_endosso, v_perc, v_bruto, a.percentual_parceiro, a.comissao_recebimento, null)
    on conflict (endosso_id) where origem = 'endosso' do update
      set tipo = excluded.tipo, competencia = excluded.competencia, valor_base = excluded.valor_base,
          percentual = excluded.percentual, valor_bruto = excluded.valor_bruto,
          percentual_parceiro = excluded.percentual_parceiro
      where public.comissoes.status = 'prevista' and not public.comissoes.ajuste_manual;
  end if;
  return null;
end;
$$;
revoke all on function seguranca.financeiro_endosso() from public, anon;
create trigger endossos_financeiro after insert or update on public.endossos
  for each row execute function seguranca.financeiro_endosso();

-- Averbação = fatura mensal: uma parcela (boleto) e a comissão sobre o prêmio líquido.
create or replace function seguranca.financeiro_averbacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.apolices%rowtype;
  v_venc date := coalesce(new.vencimento, (new.competencia + interval '1 month 9 days')::date);
  v_perc numeric;
  v_bruto numeric;
begin
  select * into a from public.apolices where id = new.apolice_id;
  if pg_trigger_depth() = 1 then
    insert into public.parcelas (apolice_id, averbacao_id, numero, vencimento, valor, status, data_pagamento)
    values (new.apolice_id, new.id, 1, v_venc, new.premio_total,
            case new.status when 'paga' then 'paga' when 'cancelada' then 'cancelada' else 'a_vencer' end,
            case when new.status = 'paga' then (now() at time zone 'America/Sao_Paulo')::date end)
    on conflict (averbacao_id) do update
      set vencimento = excluded.vencimento, valor = excluded.valor,
          status = case when excluded.status in ('paga', 'cancelada') then excluded.status
                        when public.parcelas.status in ('paga', 'cancelada') then 'a_vencer'
                        else public.parcelas.status end,
          data_pagamento = case when excluded.status = 'paga' then coalesce(public.parcelas.data_pagamento, excluded.data_pagamento) end;
  end if;

  v_perc := coalesce(new.percentual_comissao, a.percentual_comissao, 0);
  v_bruto := round(new.premio_liquido * v_perc / 100, 2);
  if new.status = 'cancelada' or v_bruto = 0 then
    delete from public.comissoes where averbacao_id = new.id and status = 'prevista' and not ajuste_manual;
    update public.comissoes set status = 'cancelada' where averbacao_id = new.id and new.status = 'cancelada' and status = 'prevista';
  else
    insert into public.comissoes (apolice_id, averbacao_id, origem, tipo, competencia, valor_base, percentual, valor_bruto,
                                  percentual_parceiro, recebimento, criado_por)
    values (new.apolice_id, new.id, 'averbacao', 'comissao', date_trunc('month', v_venc)::date, new.premio_liquido, v_perc,
            v_bruto, a.percentual_parceiro, a.comissao_recebimento, null)
    on conflict (averbacao_id) where origem = 'averbacao' do update
      set competencia = excluded.competencia, valor_base = excluded.valor_base, percentual = excluded.percentual,
          valor_bruto = excluded.valor_bruto, percentual_parceiro = excluded.percentual_parceiro
      where public.comissoes.status = 'prevista' and not public.comissoes.ajuste_manual;
  end if;
  return null;
end;
$$;
revoke all on function seguranca.financeiro_averbacao() from public, anon;
create trigger averbacoes_financeiro after insert or update on public.averbacoes
  for each row execute function seguranca.financeiro_averbacao();

-- Regerar as parcelas pela tela (com 1º vencimento escolhido).
create or replace function public.regerar_parcelas(p_apolice_id uuid, p_primeiro_vencimento date default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v int;
begin
  if not seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(p_apolice_id)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  v := seguranca.gerar_parcelas_apolice(p_apolice_id, true, p_primeiro_vencimento);
  perform seguranca.sincronizar_comissoes_apolice(p_apolice_id);
  return v;
end;
$$;
revoke all on function public.regerar_parcelas(uuid, date) from public, anon;
grant execute on function public.regerar_parcelas(uuid, date) to authenticated;

-- =====================================================================================
-- Estorno (cancelamento): o sistema calcula, o usuário escolhe o método e confirma.
--   pro_rata            : comissão × dias que faltavam / dias da vigência
--   parcelas_nao_pagas  : à vista → comissão × parcelas não pagas / total; parcelada → cancela as
--                         comissões previstas dessas parcelas e estorna as que já tinham sido recebidas
--   valor               : valor informado (extrato da seguradora ou Mapa da Uniforte)
-- =====================================================================================
create or replace function public.calcular_estorno(p_apolice_id uuid, p_metodo text, p_data date, p_valor numeric default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  a public.apolices%rowtype;
  v_comissao numeric;
  v_dias_total int;
  v_dias_rest int;
  v_nao_pagas numeric;
  v_total numeric;
  v_estorno numeric := 0;
  v_cancelar numeric := 0;
begin
  select * into a from public.apolices where id = p_apolice_id;
  if not found then
    raise exception 'Apólice não encontrada.' using errcode = '42501';
  end if;
  select coalesce(sum(valor_bruto), 0) into v_comissao from public.comissoes
   where apolice_id = p_apolice_id and origem = 'apolice' and tipo = 'comissao' and status <> 'cancelada';
  v_dias_total := greatest(a.fim_vigencia - a.inicio_vigencia, 1);
  v_dias_rest := least(greatest(a.fim_vigencia - p_data, 0), v_dias_total);
  select coalesce(sum(valor) filter (where status in ('a_vencer', 'atrasada')), 0), coalesce(sum(valor) filter (where status <> 'cancelada'), 0)
    into v_nao_pagas, v_total
    from public.parcelas where apolice_id = p_apolice_id and endosso_id is null and averbacao_id is null;

  if p_metodo = 'pro_rata' then
    v_estorno := round(v_comissao * v_dias_rest / v_dias_total, 2);
  elsif p_metodo = 'parcelas_nao_pagas' then
    if a.comissao_pagamento = 'parcelada' then
      select coalesce(sum(c.valor_bruto) filter (where c.status in ('recebida', 'divergente')), 0),
             coalesce(sum(c.valor_bruto) filter (where c.status = 'prevista'), 0)
        into v_estorno, v_cancelar
        from public.comissoes c join public.parcelas p on p.id = c.parcela_id
       where c.apolice_id = p_apolice_id and c.origem = 'apolice' and c.tipo = 'comissao' and p.status in ('a_vencer', 'atrasada');
    elsif v_total > 0 then
      v_estorno := round(v_comissao * v_nao_pagas / v_total, 2);
    end if;
  elsif p_metodo = 'valor' then
    v_estorno := round(abs(coalesce(p_valor, 0)), 2);
  else
    raise exception 'Método de estorno inválido.' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'metodo', p_metodo, 'comissao_total', v_comissao, 'estorno_bruto', v_estorno,
    'estorno_corretora', v_estorno - round(v_estorno * a.percentual_parceiro / 100, 2),
    'comissoes_canceladas', v_cancelar, 'dias_restantes', v_dias_rest, 'dias_vigencia', v_dias_total,
    'parcelas_nao_pagas', v_nao_pagas, 'parcelas_total', v_total);
end;
$$;
revoke all on function public.calcular_estorno(uuid, text, date, numeric) from public, anon;
grant execute on function public.calcular_estorno(uuid, text, date, numeric) to authenticated;

create or replace function public.registrar_estorno(
  p_apolice_id uuid, p_metodo text, p_data date, p_valor numeric default null,
  p_cancelar_parcelas boolean default true, p_observacoes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.apolices%rowtype;
  v jsonb;
  v_estorno numeric;
  v_numero int;
  v_id uuid;
begin
  if not seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(p_apolice_id)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into a from public.apolices where id = p_apolice_id;
  v := public.calcular_estorno(p_apolice_id, p_metodo, p_data, p_valor);
  v_estorno := (v ->> 'estorno_bruto')::numeric;

  if p_metodo = 'parcelas_nao_pagas' and a.comissao_pagamento = 'parcelada' then
    update public.comissoes c set status = 'cancelada'
      from public.parcelas p
     where p.id = c.parcela_id and c.apolice_id = p_apolice_id and c.origem = 'apolice' and c.tipo = 'comissao'
       and c.status = 'prevista' and p.status in ('a_vencer', 'atrasada');
  end if;

  if v_estorno > 0 then
    select coalesce(max(numero), 0) + 1 into v_numero from public.comissoes
     where apolice_id = p_apolice_id and origem = 'apolice' and tipo = 'estorno';
    insert into public.comissoes (apolice_id, origem, tipo, numero, competencia, valor_base, percentual, valor_bruto,
                                  percentual_parceiro, recebimento, metodo_estorno, observacoes)
    values (p_apolice_id, 'apolice', 'estorno', v_numero, date_trunc('month', p_data)::date, 0, a.percentual_comissao,
            -v_estorno, a.percentual_parceiro, a.comissao_recebimento, p_metodo, nullif(trim(coalesce(p_observacoes, '')), ''))
    returning id into v_id;
  end if;

  if p_cancelar_parcelas then
    update public.parcelas set status = 'cancelada'
     where apolice_id = p_apolice_id and endosso_id is null and averbacao_id is null and status in ('a_vencer', 'atrasada');
  end if;
  return v || jsonb_build_object('comissao_id', v_id);
end;
$$;
revoke all on function public.registrar_estorno(uuid, text, date, numeric, boolean, text) from public, anon;
grant execute on function public.registrar_estorno(uuid, text, date, numeric, boolean, text) to authenticated;

-- =====================================================================================
-- Conferência: modelos, importações e linhas
-- =====================================================================================
create table public.modelos_importacao (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  origem text not null check (origem in ('seguradora', 'uniforte')),
  seguradora_id uuid references public.seguradoras (id) on delete set null,
  -- { "apolice": "Nº Apólice", "endosso": "...", "parcela": "...", "valor": "...", "data": "...", "cliente": "..." }
  mapeamento jsonb not null check (mapeamento ? 'apolice' and mapeamento ? 'valor'),
  linha_cabecalho int not null default 1 check (linha_cabecalho between 1 and 50),
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index modelos_importacao_nome on public.modelos_importacao (lower(nome));

create table public.importacoes_comissao (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid references public.modelos_importacao (id) on delete set null,
  arquivo_nome text not null check (length(arquivo_nome) <= 200),
  total_linhas int not null default 0,
  casadas int not null default 0,
  divergentes int not null default 0,
  pendentes int not null default 0,
  valor_total numeric(14, 2) not null default 0,
  desfeita_em timestamptz,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now()
);
create index importacoes_comissao_criado_idx on public.importacoes_comissao (criado_em desc);

create table public.importacao_linhas (
  id uuid primary key default gen_random_uuid(),
  importacao_id uuid not null references public.importacoes_comissao (id) on delete cascade,
  linha int not null,
  numero_apolice text,
  numero_endosso text,
  parcela int,
  valor numeric(14, 2) not null,
  data_pagamento date,
  cliente text,
  status text not null default 'pendente' check (status in ('casada', 'divergente', 'pendente', 'ignorada')),
  comissao_id uuid references public.comissoes (id) on delete set null,
  observacao text
);
create index importacao_linhas_importacao_idx on public.importacao_linhas (importacao_id, linha);
create index importacao_linhas_comissao_idx on public.importacao_linhas (comissao_id) where comissao_id is not null;
create index importacao_linhas_pendentes_idx on public.importacao_linhas (status) where status = 'pendente';

-- =====================================================================================
-- RLS (tudo pelo cliente da apólice; conferência: qualquer usuário ativo)
-- =====================================================================================
create or replace function seguranca.cliente_da_comissao(p_comissao uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.cliente_id from public.comissoes c join public.apolices a on a.id = c.apolice_id where c.id = p_comissao;
$$;
revoke all on function seguranca.cliente_da_comissao(uuid) from public, anon;
grant execute on function seguranca.cliente_da_comissao(uuid) to authenticated;

alter table public.parcelas enable row level security;
create policy "parcelas: quem vê o cliente lê" on public.parcelas
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "parcelas: quem edita o cliente insere" on public.parcelas
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "parcelas: quem edita o cliente altera" on public.parcelas
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "parcelas: quem edita o cliente exclui" on public.parcelas
  for delete to authenticated using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));

alter table public.comissoes enable row level security;
create policy "comissoes: quem vê o cliente lê" on public.comissoes
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "comissoes: quem edita o cliente insere" on public.comissoes
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "comissoes: quem edita o cliente altera" on public.comissoes
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "comissoes: admin exclui" on public.comissoes
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.comissao_corretores enable row level security;
create policy "comissao_corretores: quem vê o cliente lê" on public.comissao_corretores
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_comissao(comissao_id))));

alter table public.modelos_importacao enable row level security;
create policy "modelos_importacao: usuários ativos leem" on public.modelos_importacao
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "modelos_importacao: usuários ativos inserem" on public.modelos_importacao
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "modelos_importacao: usuários ativos alteram" on public.modelos_importacao
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "modelos_importacao: admin exclui" on public.modelos_importacao
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.importacoes_comissao enable row level security;
create policy "importacoes_comissao: usuários ativos leem" on public.importacoes_comissao
  for select to authenticated using ((select seguranca.usuario_ativo()));

alter table public.importacao_linhas enable row level security;
create policy "importacao_linhas: usuários ativos leem" on public.importacao_linhas
  for select to authenticated using ((select seguranca.usuario_ativo()));

do $$
declare
  t text;
begin
  foreach t in array array['parcelas', 'comissoes', 'modelos_importacao', 'importacoes_comissao'] loop
    execute format('create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
  end loop;
  foreach t in array array['parcelas', 'comissoes', 'modelos_importacao'] loop
    execute format('create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;

-- =====================================================================================
-- Conciliação
-- =====================================================================================
-- Casa uma linha com a comissão em aberto da apólice: pelo endosso, pela parcela ou pelo valor mais próximo.
create or replace function seguranca.conciliar_linha(p_linha uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.importacao_linhas%rowtype;
  v_seguradora uuid;
  v_comissao uuid;
  v_esperado numeric;
  v_status text;
begin
  select * into l from public.importacao_linhas where id = p_linha;
  if l.status <> 'pendente' then return l.status; end if;
  select m.seguradora_id into v_seguradora
    from public.importacoes_comissao i left join public.modelos_importacao m on m.id = i.modelo_id
   where i.id = l.importacao_id;

  select c.id, c.valor_corretora into v_comissao, v_esperado
    from public.comissoes c
    join public.apolices a on a.id = c.apolice_id
    left join public.endossos e on e.id = c.endosso_id
   where seguranca.normalizar_numero(a.numero_apolice) = seguranca.normalizar_numero(l.numero_apolice)
     and (v_seguradora is null or a.seguradora_id = v_seguradora)
     and c.status in ('prevista', 'divergente') and c.valor_recebido is null
     and sign(c.valor_bruto) = sign(l.valor)
     and (l.numero_endosso is null or seguranca.normalizar_numero(e.numero_endosso) = seguranca.normalizar_numero(l.numero_endosso))
     and (l.numero_endosso is not null or l.parcela is null or (c.origem = 'apolice' and c.tipo = 'comissao' and c.numero = l.parcela))
     and not exists (select 1 from public.importacao_linhas x where x.comissao_id = c.id and x.status in ('casada', 'divergente'))
   order by abs(c.valor_corretora - l.valor), c.competencia, c.criado_em
   limit 1;

  if v_comissao is null then
    update public.importacao_linhas set observacao = coalesce(observacao, 'Nenhuma comissão em aberto encontrada para esta apólice.')
     where id = p_linha;
    return 'pendente';
  end if;
  v_status := case when abs(v_esperado - l.valor) <= 0.05 then 'casada' else 'divergente' end;
  update public.comissoes
     set valor_recebido = l.valor, data_recebimento = coalesce(l.data_pagamento, (now() at time zone 'America/Sao_Paulo')::date)
   where id = v_comissao;
  update public.importacao_linhas set status = v_status, comissao_id = v_comissao, observacao = null where id = p_linha;
  return v_status;
end;
$$;
revoke all on function seguranca.conciliar_linha(uuid) from public, anon, authenticated;

create or replace function seguranca.atualizar_totais_importacao(p_importacao uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.importacoes_comissao i set
    total_linhas = (select count(*) from public.importacao_linhas where importacao_id = i.id),
    casadas = (select count(*) from public.importacao_linhas where importacao_id = i.id and status = 'casada'),
    divergentes = (select count(*) from public.importacao_linhas where importacao_id = i.id and status = 'divergente'),
    pendentes = (select count(*) from public.importacao_linhas where importacao_id = i.id and status = 'pendente'),
    valor_total = (select coalesce(sum(valor), 0) from public.importacao_linhas where importacao_id = i.id)
  where i.id = p_importacao;
$$;
revoke all on function seguranca.atualizar_totais_importacao(uuid) from public, anon, authenticated;

-- p_linhas: [{ "linha": 2, "apolice": "123", "endosso": null, "parcela": 1, "valor": 150.3, "data": "2026-12-01", "cliente": "..." }]
create or replace function public.importar_comissoes(p_modelo_id uuid, p_arquivo text, p_linhas jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  r record;
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'O arquivo não tem linhas para importar.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_linhas) > 5000 then
    raise exception 'Máximo de 5.000 linhas por arquivo.' using errcode = '22023';
  end if;
  insert into public.importacoes_comissao (modelo_id, arquivo_nome) values (p_modelo_id, left(p_arquivo, 200))
  returning id into v_id;
  insert into public.importacao_linhas (importacao_id, linha, numero_apolice, numero_endosso, parcela, valor, data_pagamento, cliente)
  select v_id, coalesce((x ->> 'linha')::int, n::int), nullif(trim(x ->> 'apolice'), ''), nullif(trim(x ->> 'endosso'), ''),
         (x ->> 'parcela')::int, (x ->> 'valor')::numeric, (x ->> 'data')::date, left(nullif(trim(x ->> 'cliente'), ''), 200)
    from jsonb_array_elements(p_linhas) with ordinality as t(x, n)
   where (x ->> 'valor') is not null;
  for r in select id from public.importacao_linhas where importacao_id = v_id order by linha loop
    perform seguranca.conciliar_linha(r.id);
  end loop;
  perform seguranca.atualizar_totais_importacao(v_id);
  return v_id;
end;
$$;
revoke all on function public.importar_comissoes(uuid, text, jsonb) from public, anon;
grant execute on function public.importar_comissoes(uuid, text, jsonb) to authenticated;

-- Revisão manual: vincular a uma comissão, ignorar, ou tentar de novo (após cadastrar a apólice).
create or replace function public.resolver_linha(p_linha uuid, p_acao text, p_comissao uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.importacao_linhas%rowtype;
  v_esperado numeric;
  v_status text;
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into l from public.importacao_linhas where id = p_linha for update;
  if not found then
    raise exception 'Linha não encontrada.' using errcode = '42501';
  end if;
  if p_acao = 'ignorar' then
    update public.importacao_linhas set status = 'ignorada' where id = p_linha and status = 'pendente';
  elsif p_acao = 'tentar' then
    perform seguranca.conciliar_linha(p_linha);
  elsif p_acao = 'vincular' then
    if l.status <> 'pendente' then
      raise exception 'Esta linha já foi resolvida.' using errcode = '23514';
    end if;
    if not seguranca.pode_editar_cliente(seguranca.cliente_da_comissao(p_comissao)) then
      raise exception 'Sem permissão.' using errcode = '42501';
    end if;
    select valor_corretora into v_esperado from public.comissoes
     where id = p_comissao and status in ('prevista', 'divergente') and valor_recebido is null;
    if v_esperado is null then
      raise exception 'Essa comissão já tem recebimento.' using errcode = '23514';
    end if;
    v_status := case when abs(v_esperado - l.valor) <= 0.05 then 'casada' else 'divergente' end;
    update public.comissoes
       set valor_recebido = l.valor, data_recebimento = coalesce(l.data_pagamento, (now() at time zone 'America/Sao_Paulo')::date)
     where id = p_comissao;
    update public.importacao_linhas set status = v_status, comissao_id = p_comissao, observacao = null where id = p_linha;
  else
    raise exception 'Ação inválida.' using errcode = '22023';
  end if;
  perform seguranca.atualizar_totais_importacao(l.importacao_id);
  return (select status from public.importacao_linhas where id = p_linha);
end;
$$;
revoke all on function public.resolver_linha(uuid, text, uuid) from public, anon;
grant execute on function public.resolver_linha(uuid, text, uuid) to authenticated;

-- Desfaz uma importação: tira os recebimentos que ela lançou (as comissões voltam a "prevista").
create or replace function public.desfazer_importacao(p_importacao_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v int;
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.comissoes c set valor_recebido = null, data_recebimento = null
    from public.importacao_linhas l
   where l.importacao_id = p_importacao_id and l.comissao_id = c.id and l.status in ('casada', 'divergente')
     and c.valor_recebido = l.valor;
  get diagnostics v = row_count;
  update public.importacao_linhas set status = 'ignorada', comissao_id = null where importacao_id = p_importacao_id;
  update public.importacoes_comissao set desfeita_em = now() where id = p_importacao_id;
  perform seguranca.atualizar_totais_importacao(p_importacao_id);
  return v;
end;
$$;
revoke all on function public.desfazer_importacao(uuid) from public, anon;
grant execute on function public.desfazer_importacao(uuid) to authenticated;

-- =====================================================================================
-- Consultas das telas
-- =====================================================================================
create or replace function public.buscar_parcelas(
  p_status text default null,        -- a_vencer | atrasada | paga | cancelada | abertas
  p_mes date default null,           -- mês do vencimento
  p_cliente uuid default null,
  p_apolice uuid default null,
  p_termo text default null,
  p_limite int default 300
)
returns table (
  id uuid, apolice_id uuid, cliente_id uuid, cliente_nome text, numero_apolice text, seguradora text, ramo text,
  origem text, origem_descricao text, numero int, qtd int, vencimento date, valor numeric, status text,
  data_pagamento date, editada boolean
)
language sql
stable
set search_path = ''
as $$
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
   where (p_status is null or p.status = p_status or (p_status = 'abertas' and p.status in ('a_vencer', 'atrasada')))
     and (p_mes is null or date_trunc('month', p.vencimento) = date_trunc('month', p_mes))
     and (p_cliente is null or a.cliente_id = p_cliente)
     and (p_apolice is null or p.apolice_id = p_apolice)
     and (nullif(trim(coalesce(p_termo, '')), '') is null
          or lower(c.nome) like '%' || lower(trim(p_termo)) || '%'
          or seguranca.normalizar_numero(a.numero_apolice) like '%' || coalesce(seguranca.normalizar_numero(p_termo), '') || '%')
   order by p.vencimento, c.nome, p.numero
   limit least(greatest(p_limite, 1), 1000);
$$;
revoke all on function public.buscar_parcelas(text, date, uuid, uuid, text, int) from public, anon;
grant execute on function public.buscar_parcelas(text, date, uuid, uuid, text, int) to authenticated;

create or replace function public.buscar_comissoes(
  p_mes date default null,           -- competência
  p_status text default null,        -- prevista | recebida | divergente | cancelada | abertas
  p_recebimento text default null,
  p_seguradora uuid default null,
  p_corretor uuid default null,
  p_cliente uuid default null,
  p_apolice uuid default null,
  p_termo text default null,
  p_limite int default 500
)
returns table (
  id uuid, apolice_id uuid, cliente_id uuid, cliente_nome text, numero_apolice text, seguradora text, ramo text,
  origem text, origem_descricao text, tipo text, numero int, competencia date, valor_base numeric, percentual numeric,
  valor_bruto numeric, percentual_parceiro numeric, valor_parceiro numeric, valor_corretora numeric, recebimento text,
  status text, valor_recebido numeric, data_recebimento date, diferenca numeric, ajuste_manual boolean,
  metodo_estorno text, observacoes text, corretores jsonb
)
language sql
stable
set search_path = ''
as $$
  select k.id, a.id, c.id, c.nome, coalesce(a.numero_apolice, a.numero_proposta), s.nome, r.nome,
         k.origem,
         case when k.origem = 'averbacao' then 'Fatura ' || to_char(av.competencia, 'MM/YYYY')
              when k.origem = 'endosso' then 'Endosso ' || coalesce(e.numero_endosso, '')
              when k.tipo = 'estorno' then 'Estorno'
              when k.parcela_id is not null then 'Parcela ' || k.numero
              else 'Apólice' end,
         k.tipo, k.numero, k.competencia, k.valor_base, k.percentual, k.valor_bruto, k.percentual_parceiro, k.valor_parceiro,
         k.valor_corretora, k.recebimento, k.status, k.valor_recebido, k.data_recebimento, k.diferenca, k.ajuste_manual,
         k.metodo_estorno, k.observacoes,
         coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'percentual', cc.percentual, 'valor', cc.valor)
                                    order by cc.percentual desc)
                     from public.comissao_corretores cc join public.perfis p on p.id = cc.corretor_id
                    where cc.comissao_id = k.id), '[]'::jsonb)
    from public.comissoes k
    join public.apolices a on a.id = k.apolice_id
    join public.clientes c on c.id = a.cliente_id
    join public.seguradoras s on s.id = a.seguradora_id
    join public.ramos r on r.id = a.ramo_id
    left join public.endossos e on e.id = k.endosso_id
    left join public.averbacoes av on av.id = k.averbacao_id
   where (p_mes is null or k.competencia = date_trunc('month', p_mes)::date)
     and (p_status is null or k.status = p_status or (p_status = 'abertas' and k.status in ('prevista', 'divergente')))
     and (p_recebimento is null or k.recebimento = p_recebimento)
     and (p_seguradora is null or a.seguradora_id = p_seguradora)
     and (p_corretor is null or exists (select 1 from public.comissao_corretores cc where cc.comissao_id = k.id and cc.corretor_id = p_corretor))
     and (p_cliente is null or a.cliente_id = p_cliente)
     and (p_apolice is null or k.apolice_id = p_apolice)
     and (nullif(trim(coalesce(p_termo, '')), '') is null
          or lower(c.nome) like '%' || lower(trim(p_termo)) || '%'
          or seguranca.normalizar_numero(a.numero_apolice) like '%' || coalesce(seguranca.normalizar_numero(p_termo), '') || '%')
   order by k.competencia, c.nome, k.numero
   limit least(greatest(p_limite, 1), 2000);
$$;
revoke all on function public.buscar_comissoes(date, text, text, uuid, uuid, uuid, uuid, text, int) from public, anon;
grant execute on function public.buscar_comissoes(date, text, text, uuid, uuid, uuid, uuid, text, int) to authenticated;

-- Extrato do corretor: a parte de cada corretor em cada comissão (todos veem tudo, D04).
create or replace function public.extrato_corretor(p_mes date default null, p_corretor uuid default null)
returns table (
  comissao_id uuid, corretor_id uuid, corretor text, competencia date, cliente_nome text, apolice_id uuid,
  numero_apolice text, seguradora text, ramo text, tipo text, origem text, valor_bruto numeric, percentual numeric,
  valor numeric, status text, data_recebimento date
)
language sql
stable
set search_path = ''
as $$
  select k.id, p.id, p.nome, k.competencia, c.nome, a.id, coalesce(a.numero_apolice, a.numero_proposta), s.nome, r.nome,
         k.tipo, k.origem, k.valor_bruto, cc.percentual, cc.valor, k.status, k.data_recebimento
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
   order by p.nome, k.competencia, c.nome
   limit 3000;
$$;
revoke all on function public.extrato_corretor(date, uuid) from public, anon;
grant execute on function public.extrato_corretor(date, uuid) to authenticated;

create or replace function public.indicadores_financeiro(p_mes date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with mes as (select date_trunc('month', p_mes)::date as m)
  select jsonb_build_object(
    'parcelas_atrasadas', (select count(*) from public.parcelas where status = 'atrasada'),
    'valor_atrasado', (select coalesce(sum(valor), 0) from public.parcelas where status = 'atrasada'),
    'parcelas_mes', (select count(*) from public.parcelas, mes where status in ('a_vencer', 'atrasada') and date_trunc('month', vencimento) = mes.m),
    'valor_parcelas_mes', (select coalesce(sum(valor), 0) from public.parcelas, mes where status in ('a_vencer', 'atrasada') and date_trunc('month', vencimento) = mes.m),
    'comissao_prevista', (select coalesce(sum(valor_corretora), 0) from public.comissoes, mes where competencia = mes.m and status <> 'cancelada'),
    'comissao_a_receber', (select coalesce(sum(valor_corretora), 0) from public.comissoes, mes where competencia = mes.m and status = 'prevista'),
    'comissao_recebida', (select coalesce(sum(valor_recebido), 0) from public.comissoes, mes where competencia = mes.m and status in ('recebida', 'divergente')),
    'divergentes', (select count(*) from public.comissoes where status = 'divergente'),
    'linhas_pendentes', (select count(*) from public.importacao_linhas l join public.importacoes_comissao i on i.id = l.importacao_id
                          where l.status = 'pendente' and i.desfeita_em is null),
    'atrasadas_anteriores', (select count(*) from public.comissoes, mes where competencia < mes.m and status = 'prevista'));
$$;
revoke all on function public.indicadores_financeiro(date) from public, anon;
grant execute on function public.indicadores_financeiro(date) to authenticated;

-- =====================================================================================
-- Rotina diária do financeiro (07:05): parcelas atrasadas + aviso aos corretores da apólice.
-- =====================================================================================
create or replace function public.rotina_financeiro(p_hoje date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v_exec bigint;
  v_atrasadas int;
  v_avisos int := 0;
  r record;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina, detalhes) values ('financeiro', jsonb_build_object('dia', v_hoje))
  returning id into v_exec;

  update public.parcelas set status = 'atrasada' where status = 'a_vencer' and vencimento < v_hoje;
  get diagnostics v_atrasadas = row_count;

  for r in
    select p.id, p.vencimento, p.numero, ac.corretor_id, c.nome as cliente
      from public.parcelas p
      join public.apolices a on a.id = p.apolice_id
      join public.clientes c on c.id = a.cliente_id
      join public.apolice_corretores ac on ac.apolice_id = a.id
     where p.status = 'atrasada' and p.vencimento < v_hoje and p.vencimento >= v_hoje - 60
  loop
    if seguranca.notificar(
         r.corretor_id, 'parcela', 'Parcela em atraso',
         format('%s — parcela %s venceu em %s.', r.cliente, r.numero, to_char(r.vencimento, 'DD/MM/YYYY')),
         '/financeiro/parcelas?status=atrasada', format('parcela:%s:atraso', r.id), 'parcela:atraso',
         ((v_hoje + time '08:00') at time zone 'America/Sao_Paulo')) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;

  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso',
         detalhes = detalhes || jsonb_build_object('parcelas_atrasadas', v_atrasadas, 'avisos', v_avisos)
   where id = v_exec;
  return jsonb_build_object('dia', v_hoje, 'parcelas_atrasadas', v_atrasadas, 'avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_financeiro(date) from public, anon;
grant execute on function public.rotina_financeiro(date) to authenticated;

-- Push: "3 parcelas em atraso" quando agrupar.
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
                       else format('%s avisos: %s', g.qtd, g.titulo) end,
        'link', case when g.qtd = 1 then g.link when g.tipo = 'renovacao' then '/renovacoes'
                     when g.tipo = 'parcela' then '/financeiro/parcelas?status=atrasada' else '/notificacoes' end,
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

-- Histórico do cliente passa a mostrar parcelas e comissões.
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

-- Histórico da apólice inclui parcelas e comissões (só ações de pessoas, não as geradas sozinhas).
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
      or (a.tabela in ('parcelas', 'comissoes') and a.usuario_id is not null
          and coalesce(a.dados_depois, a.dados_antes) ->> 'apolice_id' = p_apolice_id::text)
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

-- Apólices já cadastradas: gera parcelas e comissões.
do $$
declare
  r record;
begin
  for r in select id from public.apolices loop
    perform seguranca.gerar_parcelas_apolice(r.id, false, null);
    perform seguranca.sincronizar_comissoes_apolice(r.id);
  end loop;
  update public.averbacoes set atualizado_em = atualizado_em;
  update public.endossos set atualizado_em = atualizado_em where status = 'emitido';
end $$;

select cron.schedule('bussola-financeiro-diaria', '5 10 * * *', $$select public.rotina_financeiro()$$);
