-- Contatos do cliente: vários telefones (telefone e WhatsApp unificados) e vários e-mails.
-- Na tela de pessoa física, "Cargo / função" passa a se chamar "Parentesco" (mesma coluna, cargo).
-- As colunas antigas telefone/email ficam com o primeiro item (quem ainda lê ou grava por elas segue
-- funcionando); whatsapp deixa de ser usado.

alter table public.contatos_cliente
  add column telefones text[] not null default '{}'
    check (cardinality(telefones) <= 10),
  add column emails text[] not null default '{}'
    check (cardinality(emails) <= 10);

update public.contatos_cliente
   set telefones = coalesce((select array_agg(distinct t) from unnest(array[telefone, whatsapp]) t where t is not null), '{}'),
       emails = case when email is null then '{}' else array[lower(email)] end;

create or replace function seguranca.normalizar_contato_cliente()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Quem grava pelas colunas antigas (cadastro rápido, Receita, comercial) entra na lista.
  if cardinality(new.telefones) = 0 and (new.telefone is not null or new.whatsapp is not null) then
    new.telefones := coalesce((select array_agg(distinct t) from unnest(array[new.telefone, new.whatsapp]) t where t is not null), '{}');
  end if;
  if cardinality(new.emails) = 0 and new.email is not null then
    new.emails := array[lower(new.email)];
  end if;
  new.telefones := coalesce((select array_agg(t order by o) from (
                     select t, min(o) o from unnest(new.telefones) with ordinality u(t, o)
                      where nullif(trim(t), '') is not null group by t) x), '{}');
  new.emails := coalesce((select array_agg(e order by o) from (
                  select lower(trim(e)) e, min(o) o from unnest(new.emails) with ordinality u(e, o)
                   where nullif(trim(e), '') is not null group by lower(trim(e))) x), '{}');
  new.telefone := new.telefones[1];
  new.email := new.emails[1];
  new.whatsapp := null;
  return new;
end;
$$;

revoke all on function seguranca.normalizar_contato_cliente() from public, anon, authenticated;

create trigger contatos_cliente_normalizar before insert or update on public.contatos_cliente
  for each row execute function seguranca.normalizar_contato_cliente();

-- Leitura de e-mails: reconhece o cliente por qualquer e-mail dos contatos.
create or replace function public.email_contexto()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'seguradoras', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'dominios', d.dominios))
        from public.seguradoras s
        cross join lateral (
          select coalesce(array_agg(distinct lower(x)) filter (where x is not null and x <> ''), '{}') as dominios
            from (
              select unnest(s.dominios_email) as x
              union all
              select regexp_replace(lower(s.site), '^(https?://)?(www\.)?([^/:]+).*$', '\3')
              union all
              select split_part(lower(c.email), '@', 2) from public.contatos_seguradora c where c.seguradora_id = s.id
            ) t
        ) d
       where s.ativa), '[]'::jsonb),
    'clientes', coalesce((
      select jsonb_agg(jsonb_build_object('email', e.email, 'cliente_id', e.cliente_id))
        from (
          select lower(email) as email, id as cliente_id from public.clientes where email is not null
          union
          select lower(x), cliente_id from public.contatos_cliente, unnest(emails) x where x is not null
        ) e), '[]'::jsonb),
    'modelos', coalesce((select jsonb_agg(to_jsonb(m)) from public.modelos_leitura_email m where m.ativo), '[]'::jsonb)
  );
$$;

revoke all on function public.email_contexto() from public, anon, authenticated;
grant execute on function public.email_contexto() to service_role;

-- Busca de clientes: acha por qualquer telefone ou e-mail dos contatos.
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
         f.status, f.origem, f.corretor_responsavel_id, p.nome, count(*) over ()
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
  order by lower(f.nome)
  limit least(greatest(p_limite, 1), 200) offset greatest(p_deslocamento, 0);
$$;

