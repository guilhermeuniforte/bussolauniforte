-- Módulo 4 (ajuste) — vários endereços por cliente, WhatsApp nos contatos e importação dos sócios
-- da Receita como vínculos. As colunas de endereço/contato em "clientes" deixam de ser usadas pela
-- tela (os dados existentes são copiados para as tabelas novas e continuam lá, sem uso).

-- =====================================================================================
-- Endereços
-- =====================================================================================
create table public.enderecos_cliente (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  tipo text not null default 'principal'
    check (tipo in ('principal', 'comercial', 'residencial', 'cobranca', 'entrega', 'filial', 'outro')),
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf text check (uf ~ '^[A-Z]{2}$'),
  principal boolean not null default false,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (coalesce(logradouro, cidade, cep) is not null)
);
create index enderecos_cliente_cliente_idx on public.enderecos_cliente (cliente_id);

alter table public.enderecos_cliente enable row level security;
create policy "enderecos_cliente: quem vê o cliente lê" on public.enderecos_cliente
  for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "enderecos_cliente: quem edita o cliente insere" on public.enderecos_cliente
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "enderecos_cliente: quem edita o cliente altera" on public.enderecos_cliente
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_id))) with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "enderecos_cliente: quem edita o cliente exclui" on public.enderecos_cliente
  for delete to authenticated using ((select seguranca.pode_editar_cliente(cliente_id)));
create trigger enderecos_cliente_auditoria after insert or update or delete on public.enderecos_cliente
  for each row execute function seguranca.registrar_auditoria();
create trigger enderecos_cliente_atualizado_em before update on public.enderecos_cliente
  for each row execute function seguranca.tocar_atualizado_em();

insert into public.enderecos_cliente (cliente_id, tipo, cep, logradouro, numero, complemento, bairro, cidade, uf, principal)
select id, 'principal', cep, logradouro, numero, complemento, bairro, cidade, uf, true
from public.clientes
where coalesce(logradouro, cidade, cep) is not null;

-- =====================================================================================
-- Contatos: WhatsApp; e o e-mail/telefone que estavam no cadastro viram um contato
-- =====================================================================================
alter table public.contatos_cliente add column whatsapp text;

insert into public.contatos_cliente (cliente_id, nome, email, telefone, whatsapp, principal)
select id, 'Geral', email, telefone, whatsapp, true
from public.clientes
where coalesce(email, telefone, whatsapp) is not null;

-- =====================================================================================
-- Busca: inclui contatos (e-mail, telefone, WhatsApp, nome) e endereço principal
-- =====================================================================================
create or replace function public.buscar_clientes(
  p_termo text default null,
  p_status text default null,
  p_responsavel uuid default null,
  p_origem text default null,
  p_limite int default 50,
  p_deslocamento int default 0
)
returns table (
  id uuid, tipo text, nome text, nome_fantasia text, documento text, telefone text, whatsapp text,
  email text, cidade text, uf text, status text, origem text, corretor_responsavel_id uuid,
  responsavel text, total bigint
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
      and (p_origem is null or c.origem = p_origem)
      and (
        termo.t is null
        or lower(c.nome) like '%' || termo.t || '%'
        or lower(coalesce(c.nome_fantasia, '')) like '%' || termo.t || '%'
        or (length(termo.alfa) >= 3 and c.documento like '%' || termo.alfa || '%')
        or exists (
          select 1 from public.contatos_cliente k
          where k.cliente_id = c.id and (
            lower(coalesce(k.email, '')) like '%' || termo.t || '%'
            or lower(k.nome) like '%' || termo.t || '%'
            or (length(termo.digitos) >= 4 and (
                  regexp_replace(coalesce(k.telefone, ''), '\D', '', 'g') like '%' || termo.digitos || '%'
               or regexp_replace(coalesce(k.whatsapp, ''), '\D', '', 'g') like '%' || termo.digitos || '%'))))
        or (length(termo.alfa) >= 3 and exists (
              select 1 from public.bens b where b.cliente_id = c.id and b.placa like '%' || termo.alfa || '%'))
      )
  )
  select f.id, f.tipo, f.nome, f.nome_fantasia, f.documento, k.telefone, k.whatsapp, k.email, e.cidade, e.uf,
         f.status, f.origem, f.corretor_responsavel_id, p.nome, count(*) over ()
  from filtrados f
  left join public.perfis p on p.id = f.corretor_responsavel_id
  left join lateral (
    select k.telefone, k.whatsapp, k.email from public.contatos_cliente k
    where k.cliente_id = f.id order by k.principal desc, k.criado_em limit 1
  ) k on true
  left join lateral (
    select e.cidade, e.uf from public.enderecos_cliente e
    where e.cliente_id = f.id order by e.principal desc, e.criado_em limit 1
  ) e on true
  order by lower(f.nome)
  limit least(greatest(p_limite, 1), 200) offset greatest(p_deslocamento, 0);
$$;

-- Histórico da ficha: passa a incluir os endereços.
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
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

-- =====================================================================================
-- Sócios da Receita → vínculos
-- p_socios: [{ "nome": "...", "tipo": "pf"|"pj", "documento": "CNPJ completo ou null", "qualificacao": "..." }]
-- Empresa sócia: acha pelo CNPJ ou cadastra. Pessoa: a Receita esconde parte do CPF, então acha
-- pelo nome exato (se houver só um) ou cadastra como prospect. Vínculo repetido é ignorado.
-- SECURITY INVOKER: o RLS de quem chama vale para tudo.
-- =====================================================================================
create or replace function public.importar_socios_receita(p_cliente_id uuid, p_socios jsonb)
returns int
language plpgsql
set search_path = ''
as $$
declare
  s jsonb;
  v_nome text;
  v_tipo text;
  v_doc text;
  v_socio uuid;
  v_responsavel uuid;
  n int := 0;
  inseridos int;
begin
  if not (select seguranca.pode_editar_cliente(p_cliente_id)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select corretor_responsavel_id into v_responsavel from public.clientes where id = p_cliente_id;

  for s in select * from jsonb_array_elements(coalesce(p_socios, '[]'::jsonb))
  loop
    v_socio := null;
    v_nome := nullif(trim(s ->> 'nome'), '');
    continue when v_nome is null;
    v_tipo := case when s ->> 'tipo' = 'pj' then 'pj' else 'pf' end;
    v_doc := upper(regexp_replace(coalesce(s ->> 'documento', ''), '[^0-9A-Za-z]', '', 'g'));
    if v_tipo = 'pj' and length(v_doc) = 14 then
      select id into v_socio from public.clientes where documento = v_doc;
    else
      v_doc := null;
      select c.id into v_socio from public.clientes c
       where c.tipo = v_tipo and lower(c.nome) = lower(v_nome)
         and (select count(*) from public.clientes c2 where c2.tipo = v_tipo and lower(c2.nome) = lower(v_nome)) = 1;
    end if;

    if v_socio is null then
      insert into public.clientes (tipo, nome, documento, status, corretor_responsavel_id, observacoes)
      values (v_tipo, v_nome, v_doc, 'prospect', v_responsavel, 'Cadastrado a partir do quadro societário da Receita.')
      returning id into v_socio;
    end if;

    continue when v_socio = p_cliente_id;
    insert into public.vinculos_cliente (cliente_origem_id, cliente_destino_id, tipo, descricao)
    values (v_socio, p_cliente_id, 'socio', nullif(trim(s ->> 'qualificacao'), ''))
    on conflict (cliente_origem_id, cliente_destino_id, tipo) do nothing;
    get diagnostics inseridos = row_count;
    n := n + inseridos;
  end loop;
  return n;
end;
$$;
revoke all on function public.importar_socios_receita(uuid, jsonb) from public, anon;
grant execute on function public.importar_socios_receita(uuid, jsonb) to authenticated;
