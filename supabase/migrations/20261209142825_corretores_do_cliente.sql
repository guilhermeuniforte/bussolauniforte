-- Módulo 23 — Corretores do cliente.
-- Cadastro de corretores (com ou sem usuário no sistema) e vários corretores por cliente.
-- O "corretor responsável" (clientes.corretor_responsavel_id) continua: é o principal, usado por
-- agenda, metas e painel. Os vínculos daqui dizem quem mais atende o cliente (D142).

-- =====================================================================================
-- Corretores
-- =====================================================================================
create table public.corretores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  email text,
  telefone text,
  -- Corretor que também é usuário da Bússola. Sem usuário: corretor de fora (ex.: da Uniforte).
  perfil_id uuid unique references public.perfis (id) on delete set null,
  ativo boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index corretores_nome_unico on public.corretores (lower(nome));
comment on table public.corretores is
  'Corretores que atendem clientes: usuários da Bússola (perfil_id) e corretores de fora, sem usuário.';

-- Todo usuário vira corretor (os que já existem e os que forem convidados depois).
insert into public.corretores (nome, perfil_id, email, ativo)
select p.nome, p.id, p.email, p.ativo from public.perfis p
on conflict do nothing;

create or replace function seguranca.criar_corretor_do_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Se já havia um corretor de fora com o mesmo nome, ele passa a ser este usuário.
  update public.corretores set perfil_id = new.id
   where perfil_id is null and lower(nome) = lower(new.nome);
  if not found then
    insert into public.corretores (nome, perfil_id, email)
    values (new.nome, new.id, new.email)
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.criar_corretor_do_perfil() from public, anon, authenticated;
create trigger perfis_criar_corretor after insert on public.perfis
  for each row execute function seguranca.criar_corretor_do_perfil();

-- =====================================================================================
-- Corretores de cada cliente
-- =====================================================================================
create table public.cliente_corretores (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  corretor_id uuid not null references public.corretores (id) on delete restrict,
  criado_em timestamptz not null default now(),
  unique (cliente_id, corretor_id)
);
create index cliente_corretores_corretor_idx on public.cliente_corretores (corretor_id);

-- =====================================================================================
-- RLS e auditoria
-- =====================================================================================
alter table public.corretores enable row level security;
create policy "corretores: usuários ativos leem" on public.corretores
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "corretores: admin insere" on public.corretores
  for insert to authenticated with check ((select seguranca.eh_admin()));
create policy "corretores: admin altera" on public.corretores
  for update to authenticated using ((select seguranca.eh_admin())) with check ((select seguranca.eh_admin()));
create policy "corretores: admin exclui" on public.corretores
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.cliente_corretores enable row level security;
create policy "cliente_corretores: quem vê o cliente lê" on public.cliente_corretores
  for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "cliente_corretores: quem edita o cliente insere" on public.cliente_corretores
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "cliente_corretores: quem edita o cliente exclui" on public.cliente_corretores
  for delete to authenticated using ((select seguranca.pode_editar_cliente(cliente_id)));

create trigger corretores_auditoria after insert or update or delete on public.corretores
  for each row execute function seguranca.registrar_auditoria();
create trigger corretores_atualizado_em before update on public.corretores
  for each row execute function seguranca.tocar_atualizado_em();
create trigger cliente_corretores_auditoria after insert or delete on public.cliente_corretores
  for each row execute function seguranca.registrar_auditoria();

-- Grava a lista completa de corretores do cliente (tira os que saíram, põe os que entraram).
-- SECURITY INVOKER: o RLS decide se pode.
create or replace function public.salvar_corretores_cliente(p_cliente_id uuid, p_corretores uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.cliente_corretores
   where cliente_id = p_cliente_id and not (corretor_id = any (coalesce(p_corretores, '{}')));
  insert into public.cliente_corretores (cliente_id, corretor_id)
  select p_cliente_id, x from unnest(coalesce(p_corretores, '{}')) x
  on conflict do nothing;
end;
$$;
revoke all on function public.salvar_corretores_cliente(uuid, uuid[]) from public, anon;
grant execute on function public.salvar_corretores_cliente(uuid, uuid[]) to authenticated;

-- =====================================================================================
-- Importações: endereço, e-mail e telefone gravados nas colunas antigas de "clientes"
-- (importar planilha) passam para as tabelas que a tela usa, se o cliente ainda não tiver.
-- =====================================================================================
create or replace function seguranca.copiar_contato_endereco_cliente()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(new.logradouro, new.cidade, new.cep) is not null
     and not exists (select 1 from public.enderecos_cliente e where e.cliente_id = new.id) then
    insert into public.enderecos_cliente (cliente_id, tipo, cep, logradouro, numero, complemento, bairro, cidade, uf, principal)
    values (new.id, 'principal', new.cep, new.logradouro, new.numero, new.complemento, new.bairro, new.cidade, new.uf, true);
  end if;
  if coalesce(new.email, new.telefone) is not null
     and not exists (select 1 from public.contatos_cliente k where k.cliente_id = new.id) then
    insert into public.contatos_cliente (cliente_id, nome, telefones, emails, principal)
    values (new.id, left(new.nome, 120),
            case when new.telefone is null then '{}'::text[] else array[new.telefone] end,
            case when new.email is null then '{}'::text[] else array[new.email] end,
            true);
  end if;
  return null;
end;
$$;
revoke all on function seguranca.copiar_contato_endereco_cliente() from public, anon, authenticated;
create trigger clientes_copiar_contato_endereco
  after insert or update of cep, logradouro, cidade, email, telefone on public.clientes
  for each row execute function seguranca.copiar_contato_endereco_cliente();

-- O que já foi importado antes desta regra.
insert into public.enderecos_cliente (cliente_id, tipo, cep, logradouro, numero, complemento, bairro, cidade, uf, principal)
select c.id, 'principal', c.cep, c.logradouro, c.numero, c.complemento, c.bairro, c.cidade, c.uf, true
  from public.clientes c
 where coalesce(c.logradouro, c.cidade, c.cep) is not null
   and not exists (select 1 from public.enderecos_cliente e where e.cliente_id = c.id);
insert into public.contatos_cliente (cliente_id, nome, telefones, emails, principal)
select c.id, left(c.nome, 120),
       case when c.telefone is null then '{}'::text[] else array[c.telefone] end,
       case when c.email is null then '{}'::text[] else array[c.email] end,
       true
  from public.clientes c
 where coalesce(c.email, c.telefone) is not null
   and not exists (select 1 from public.contatos_cliente k where k.cliente_id = c.id);

-- =====================================================================================
-- Busca da lista: filtro por corretor (qualquer um dos vinculados) e os nomes dos corretores.
-- =====================================================================================
drop function public.buscar_clientes(text, text, uuid, text, int, int);
create function public.buscar_clientes(
  p_termo text default null,
  p_status text default null,
  p_responsavel uuid default null,
  p_origem text default null,
  p_limite int default 50,
  p_deslocamento int default 0,
  p_corretor uuid default null
)
returns table (
  id uuid, tipo text, nome text, nome_fantasia text, documento text, telefone text, whatsapp text,
  email text, cidade text, uf text, status text, origem text, corretor_responsavel_id uuid,
  responsavel text, corretores text, total bigint
)
language sql
stable
set search_path = ''
as $$
  with termo as (
    select
      nullif(lower(trim(coalesce(p_termo, ''))), '') as t,
      nullif(upper(regexp_replace(coalesce(p_termo, ''), '[^0-9A-Za-z]', '', 'g')), '') as alfa,
      nullif(regexp_replace(coalesce(p_termo, ''), '\D', '', 'g'), '') as digitos
  ),
  filtrados as (
    select c.*
    from public.clientes c, termo
    where (p_status is null or c.status = p_status)
      and (p_responsavel is null or c.corretor_responsavel_id = p_responsavel)
      and (p_corretor is null or exists (
            select 1 from public.cliente_corretores cc where cc.cliente_id = c.id and cc.corretor_id = p_corretor))
      and (p_origem is null or c.origem = p_origem)
      and (
        termo.t is null
        or lower(c.nome) like '%' || termo.t || '%'
        or lower(coalesce(c.nome_fantasia, '')) like '%' || termo.t || '%'
        or (length(termo.alfa) >= 3 and c.documento like '%' || termo.alfa || '%')
        or exists (
          select 1 from public.contatos_cliente k
          where k.cliente_id = c.id and (
            exists (select 1 from unnest(k.emails) x where x like '%' || termo.t || '%')
            or lower(k.nome) like '%' || termo.t || '%'
            or (length(termo.digitos) >= 4 and exists (
                  select 1 from unnest(k.telefones) x
                   where regexp_replace(x, '\D', '', 'g') like '%' || termo.digitos || '%'))))
        or (length(termo.alfa) >= 3 and exists (
              select 1 from public.bens b where b.cliente_id = c.id and b.placa like '%' || termo.alfa || '%'))
      )
  )
  select f.id, f.tipo, f.nome, f.nome_fantasia, f.documento, k.telefone, k.whatsapp, k.email, e.cidade, e.uf,
         f.status, f.origem, f.corretor_responsavel_id, p.nome, cr.nomes, count(*) over ()
  from filtrados f
  left join public.perfis p on p.id = f.corretor_responsavel_id
  left join lateral (
    -- Todo número serve para ligar e para WhatsApp (D140): o primeiro vai nos dois.
    select k.telefones[1] as telefone, k.telefones[1] as whatsapp, k.emails[1] as email from public.contatos_cliente k
    where k.cliente_id = f.id order by k.principal desc, k.criado_em limit 1
  ) k on true
  left join lateral (
    select e.cidade, e.uf from public.enderecos_cliente e
    where e.cliente_id = f.id order by e.principal desc, e.criado_em limit 1
  ) e on true
  left join lateral (
    select string_agg(r.nome, ', ' order by r.nome) as nomes
    from public.cliente_corretores cc join public.corretores r on r.id = cc.corretor_id
    where cc.cliente_id = f.id
  ) cr on true
  order by lower(f.nome)
  limit least(greatest(p_limite, 1), 200) offset greatest(p_deslocamento, 0);
$$;
revoke all on function public.buscar_clientes(text, text, uuid, text, int, int, uuid) from public, anon;
grant execute on function public.buscar_clientes(text, text, uuid, text, int, int, uuid) to authenticated;
