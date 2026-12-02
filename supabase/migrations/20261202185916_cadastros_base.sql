-- Módulo 3 — Cadastros base: seguradoras, contatos, ramos, produtos, parceiros e regras de comissão.
-- Leitura: todo usuário ativo. Escrita: só o admin. Tudo com auditoria.

-- Atualiza "atualizado_em" em qualquer tabela que tenha a coluna.
create or replace function seguranca.tocar_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- =====================================================================================
-- Seguradoras
-- =====================================================================================
create table public.seguradoras (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  razao_social text,
  cnpj text,
  codigo_susep text,
  site text,
  portal_corretor text,
  ativa boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index seguradoras_nome_unico on public.seguradoras (lower(nome));
create unique index seguradoras_cnpj_unico on public.seguradoras (cnpj) where cnpj is not null;

create table public.contatos_seguradora (
  id uuid primary key default gen_random_uuid(),
  seguradora_id uuid not null references public.seguradoras (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 120),
  area text not null default 'comercial'
    check (area in ('comercial', 'sinistro', 'cobranca', 'emissao', 'outro')),
  email text,
  telefone text,
  whatsapp text,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index contatos_seguradora_seguradora_idx on public.contatos_seguradora (seguradora_id);

-- =====================================================================================
-- Ramos e produtos
-- =====================================================================================
create table public.ramos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  grupo text not null
    check (grupo in ('automovel', 'patrimonial', 'pessoas', 'transportes', 'responsabilidade', 'garantia', 'outro')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index ramos_nome_unico on public.ramos (lower(nome));

create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  seguradora_id uuid not null references public.seguradoras (id) on delete restrict,
  ramo_id uuid not null references public.ramos (id) on delete restrict,
  nome text,
  ativo boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index produtos_unico on public.produtos (seguradora_id, ramo_id, lower(coalesce(nome, '')));
create index produtos_ramo_idx on public.produtos (ramo_id);

-- =====================================================================================
-- Parceiros de co-corretagem
-- =====================================================================================
create table public.parceiros (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  cnpj text,
  codigo_susep text,
  contato_nome text,
  email text,
  telefone text,
  ativo boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index parceiros_nome_unico on public.parceiros (lower(nome));

-- =====================================================================================
-- Regras de comissão
-- percentual_comissao: quanto a seguradora paga sobre o prêmio líquido (ex.: 20 ou 25).
-- percentual_parceiro: quanto dessa comissão fica com o parceiro (Uniforte).
-- O restante (100 − parceiro) é do corretor que vendeu.
-- Campos em branco = "não definido aqui": vale o da regra menos específica.
-- =====================================================================================
create table public.regras_comissao (
  id uuid primary key default gen_random_uuid(),
  seguradora_id uuid references public.seguradoras (id) on delete cascade,
  ramo_id uuid references public.ramos (id) on delete cascade,
  corretor_id uuid references public.perfis (id) on delete cascade,
  parceiro_id uuid references public.parceiros (id) on delete set null,
  percentual_comissao numeric(5, 2) check (percentual_comissao between 0 and 100),
  percentual_parceiro numeric(5, 2) check (percentual_parceiro between 0 and 100),
  ativa boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint regras_comissao_combinacao_unica unique nulls not distinct (seguradora_id, ramo_id, corretor_id)
);
create index regras_comissao_seguradora_idx on public.regras_comissao (seguradora_id);
create index regras_comissao_ramo_idx on public.regras_comissao (ramo_id);
create index regras_comissao_corretor_idx on public.regras_comissao (corretor_id);
create index regras_comissao_parceiro_idx on public.regras_comissao (parceiro_id);

comment on table public.regras_comissao is
  'Regras de comissão. Vale a mais específica, campo a campo: seguradora (peso 4) + ramo (2) + corretor (1).';

-- Regra que vale para um caso, campo a campo (cada percentual vem da regra mais específica que o define).
-- SECURITY INVOKER: respeita o RLS de quem chama.
create or replace function public.regra_comissao_aplicavel(
  p_seguradora_id uuid,
  p_ramo_id uuid,
  p_corretor_id uuid default null
)
returns table (
  percentual_comissao numeric,
  percentual_parceiro numeric,
  percentual_corretor numeric,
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
      (case when r.seguradora_id is not null then 4 else 0 end)
      + (case when r.ramo_id is not null then 2 else 0 end)
      + (case when r.corretor_id is not null then 1 else 0 end) as peso
    from public.regras_comissao r
    where r.ativa
      and (r.seguradora_id is null or r.seguradora_id = p_seguradora_id)
      and (r.ramo_id is null or r.ramo_id = p_ramo_id)
      and (r.corretor_id is null or r.corretor_id = p_corretor_id)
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

revoke all on function public.regra_comissao_aplicavel(uuid, uuid, uuid) from public, anon;
grant execute on function public.regra_comissao_aplicavel(uuid, uuid, uuid) to authenticated;

-- =====================================================================================
-- RLS, auditoria e "atualizado_em" em todas as tabelas do módulo
-- =====================================================================================
do $$
declare
  t text;
begin
  foreach t in array array['seguradoras', 'contatos_seguradora', 'ramos', 'produtos', 'parceiros', 'regras_comissao']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: usuários ativos leem" on public.%1$I for select to authenticated using ((select seguranca.usuario_ativo()))', t);
    execute format(
      'create policy "%1$s: admin insere" on public.%1$I for insert to authenticated with check ((select seguranca.eh_admin()))', t);
    execute format(
      'create policy "%1$s: admin altera" on public.%1$I for update to authenticated using ((select seguranca.eh_admin())) with check ((select seguranca.eh_admin()))', t);
    execute format(
      'create policy "%1$s: admin exclui" on public.%1$I for delete to authenticated using ((select seguranca.eh_admin()))', t);
    execute format(
      'create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
    execute format(
      'create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;

revoke all on function seguranca.tocar_atualizado_em() from public, anon;

-- =====================================================================================
-- Carga inicial
-- =====================================================================================
insert into public.parceiros (nome, observacoes)
values ('Uniforte Seguros', 'Parceiro de co-corretagem. Preencha CNPJ, SUSEP e contato.');

insert into public.ramos (nome, grupo) values
  ('Auto', 'automovel'),
  ('Caminhão', 'automovel'),
  ('Frota', 'automovel'),
  ('RCTR-C', 'transportes'),
  ('RC-DC', 'transportes'),
  ('RCF-DC', 'transportes'),
  ('Transporte nacional', 'transportes'),
  ('Transporte internacional', 'transportes'),
  ('Vida individual', 'pessoas'),
  ('Vida em grupo', 'pessoas'),
  ('Acidentes pessoais', 'pessoas'),
  ('Viagem', 'pessoas'),
  ('Prestamista', 'pessoas'),
  ('Saúde', 'pessoas'),
  ('Odonto', 'pessoas'),
  ('Residencial', 'patrimonial'),
  ('Empresarial', 'patrimonial'),
  ('Condomínio', 'patrimonial'),
  ('RC geral', 'responsabilidade'),
  ('RC profissional', 'responsabilidade'),
  ('Seguro garantia', 'garantia'),
  ('Garantia aduaneira', 'garantia'),
  ('Fiança locatícia', 'garantia');

insert into public.seguradoras (nome)
select unnest(array[
  'AGILIZA', 'AIG', 'AKAD', 'ALFA', 'ALIRO', 'ALLIANZ', 'AMIL', 'ARUANA', 'AVLA', 'AXA', 'AZOS', 'AZUL',
  'C6 BANK', 'BANCORBRAS', 'BERKLEY', 'BMG', 'BRADESCO', 'BS2', 'BUONNY', 'BVIX', 'CHUBB',
  'CLUBE ENERGIA', 'COMPACTA', 'EXCELSIOR', 'CORIS', 'DARWIN', 'DELTA', 'ESSOR', 'EZZE', 'EURO BANK',
  'FAIRFAX', 'FATOR', 'FEDERAL', 'FIDUCIA', 'GENTE', 'GERTRAN', 'GPS - PAMCARY', 'HDI', 'HELPPI.ME',
  'HOUSE CREDI', 'HUMANA', 'ICATU', 'ITAU', 'JUNTO', 'KLIOS', 'KOVR', 'MAPFRE', 'MBM', 'MED SENIOR',
  'METLIFE', 'MITSUI', 'MONGERAL', 'ODONTOPREV', 'OMINT', 'PIER', 'PORTO SEGURO', 'POTTENCIAL',
  'PRUDENTIAL', 'PST', 'QUALICORP', 'SANCOR', 'SURA', 'SERRA COMPANY', 'SIMETRIA', 'SOLION', 'SOMPO',
  'SUHAI', 'SUL AMERICA', 'SWISS RE', 'TOKIO MARINE', 'UNIMED', 'UNIODONTO', 'VALLOR', 'VERTTICE',
  'YELUM', 'ZURICH'
]);
