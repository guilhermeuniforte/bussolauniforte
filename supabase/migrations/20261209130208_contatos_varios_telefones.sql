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
