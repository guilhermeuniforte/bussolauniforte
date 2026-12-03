-- Módulo 3 (ajuste) — um produto pode abranger vários ramos (ex.: Allianz "Pequeno Transportador"
-- com RCTR-C + RC-DC), e a regra de comissão pode ser por produto ou por produto + ramo.

-- =====================================================================================
-- Produtos com vários ramos
-- =====================================================================================
create table public.produto_ramos (
  id uuid primary key default gen_random_uuid(),
  produto_id uuid not null references public.produtos (id) on delete cascade,
  ramo_id uuid not null references public.ramos (id) on delete restrict,
  criado_em timestamptz not null default now(),
  unique (produto_id, ramo_id)
);
create index produto_ramos_ramo_idx on public.produto_ramos (ramo_id);
comment on table public.produto_ramos is 'Ramos que cada produto abrange (um ou vários).';

insert into public.produto_ramos (produto_id, ramo_id) select id, ramo_id from public.produtos;

drop index public.produtos_unico;
drop index if exists public.produtos_ramo_idx;
alter table public.produtos drop column ramo_id;
update public.produtos set nome = 'Produto sem nome' where nome is null;
alter table public.produtos alter column nome set not null;
create unique index produtos_unico on public.produtos (seguradora_id, lower(nome));
comment on table public.produtos is 'Produtos de cada seguradora (nome único por seguradora), com um ou mais ramos.';

alter table public.produto_ramos enable row level security;
create policy "produto_ramos: usuários ativos leem" on public.produto_ramos
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "produto_ramos: admin insere" on public.produto_ramos
  for insert to authenticated with check ((select seguranca.eh_admin()));
create policy "produto_ramos: admin altera" on public.produto_ramos
  for update to authenticated using ((select seguranca.eh_admin())) with check ((select seguranca.eh_admin()));
create policy "produto_ramos: admin exclui" on public.produto_ramos
  for delete to authenticated using ((select seguranca.eh_admin()));
create trigger produto_ramos_auditoria after insert or update or delete on public.produto_ramos
  for each row execute function seguranca.registrar_auditoria();

-- Grava o produto e seus ramos de uma vez (tudo ou nada). SECURITY INVOKER: o RLS decide.
create or replace function public.salvar_produto(
  p_id uuid,
  p_seguradora_id uuid,
  p_nome text,
  p_ativo boolean,
  p_observacoes text,
  p_ramos uuid[]
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  if coalesce(array_length(p_ramos, 1), 0) = 0 then
    raise exception 'Escolha pelo menos um ramo.' using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.produtos (seguradora_id, nome, ativo, observacoes)
    values (p_seguradora_id, p_nome, p_ativo, p_observacoes)
    returning id into v_id;
  else
    update public.produtos
       set seguradora_id = p_seguradora_id, nome = p_nome, ativo = p_ativo, observacoes = p_observacoes
     where id = v_id;
    if not found then
      raise exception 'Produto não encontrado.' using errcode = '42501';
    end if;
  end if;

  delete from public.produto_ramos where produto_id = v_id and ramo_id <> all (p_ramos);
  insert into public.produto_ramos (produto_id, ramo_id)
  select v_id, r from unnest(p_ramos) as r
  on conflict (produto_id, ramo_id) do nothing;

  return v_id;
end;
$$;
revoke all on function public.salvar_produto(uuid, uuid, text, boolean, text, uuid[]) from public, anon;
grant execute on function public.salvar_produto(uuid, uuid, text, boolean, text, uuid[]) to authenticated;

-- =====================================================================================
-- Regra de comissão por produto
-- =====================================================================================
alter table public.regras_comissao
  add column produto_id uuid references public.produtos (id) on delete restrict;
create index regras_comissao_produto_idx on public.regras_comissao (produto_id);

alter table public.regras_comissao drop constraint regras_comissao_combinacao_unica;
alter table public.regras_comissao
  add constraint regras_comissao_combinacao_unica unique nulls not distinct (produto_id, seguradora_id, ramo_id);

-- Com produto: a seguradora vem dele, e o ramo (se houver) precisa ser um dos ramos do produto.
create or replace function seguranca.conferir_regra_produto()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.produto_id is not null then
    select p.seguradora_id into new.seguradora_id from public.produtos p where p.id = new.produto_id;
    if new.ramo_id is not null and not exists (
      select 1 from public.produto_ramos pr where pr.produto_id = new.produto_id and pr.ramo_id = new.ramo_id
    ) then
      raise exception 'O ramo escolhido não faz parte deste produto.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.conferir_regra_produto() from public, anon;

create trigger regras_comissao_produto before insert or update on public.regras_comissao
  for each row execute function seguranca.conferir_regra_produto();

comment on table public.regras_comissao is
  'Regras de comissão. Vale a mais específica, campo a campo: produto + ramo > produto > seguradora + ramo > seguradora > ramo > padrão geral. A divisão entre corretores fica em cada venda.';

drop function public.regra_comissao_aplicavel(uuid, uuid);

create or replace function public.regra_comissao_aplicavel(
  p_seguradora_id uuid,
  p_ramo_id uuid,
  p_produto_id uuid default null
)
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
      (case when r.produto_id is not null then 4 else 0 end)
      + (case when r.seguradora_id is not null then 2 else 0 end)
      + (case when r.ramo_id is not null then 1 else 0 end) as peso
    from public.regras_comissao r
    where r.ativa
      and (r.produto_id is null or r.produto_id = p_produto_id)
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

revoke all on function public.regra_comissao_aplicavel(uuid, uuid, uuid) from public, anon;
grant execute on function public.regra_comissao_aplicavel(uuid, uuid, uuid) to authenticated;
