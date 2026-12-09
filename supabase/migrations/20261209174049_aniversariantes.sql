-- Módulo 24 — Aniversariantes (D147).
-- PF: data de nascimento; PJ: data de fundação (mesma coluna data_nascimento, já rotulada
-- "Data de fundação" no cadastro de empresa). Empresas sem a data são consultadas na Receita
-- (BrasilAPI / CNPJ.ws, gratuitas) por uma rotina do sistema, aos poucos.

alter table public.clientes add column cnpj_consultado_em timestamptz;
comment on column public.clientes.cnpj_consultado_em is
  'Última consulta automática da data de fundação na Receita (rotina de aniversariantes).';

-- Aniversários (nascimento ou fundação) num período, com a data em que caem e quantos anos fazem.
-- 29/02 cai em 28/02 nos anos que não são bissextos. SECURITY INVOKER: o RLS de clientes vale.
create or replace function public.aniversariantes(p_inicio date, p_fim date)
returns table (
  id uuid, tipo text, nome text, nome_fantasia text, data_original date, dia date, anos int,
  telefone text, email text, corretores text
)
language sql
stable
set search_path = ''
as $$
  with anos as (
    select generate_series(extract(year from p_inicio)::int, extract(year from p_fim)::int) as a
  ),
  ocorrencias as (
    select c.id, c.tipo, c.nome, c.nome_fantasia, c.data_nascimento,
           case when extract(month from c.data_nascimento) = 2 and extract(day from c.data_nascimento) = 29
                     and not (anos.a % 4 = 0 and (anos.a % 100 <> 0 or anos.a % 400 = 0))
                then make_date(anos.a, 2, 28)
                else make_date(anos.a, extract(month from c.data_nascimento)::int, extract(day from c.data_nascimento)::int)
           end as dia,
           anos.a - extract(year from c.data_nascimento)::int as anos
      from public.clientes c, anos
     where c.data_nascimento is not null and c.status <> 'inativo'
       and p_fim >= p_inicio and p_fim - p_inicio <= 400
  )
  select o.id, o.tipo, o.nome, o.nome_fantasia, o.data_nascimento, o.dia, o.anos,
         k.telefones[1], k.emails[1], cr.nomes
    from ocorrencias o
    left join lateral (
      select k.telefones, k.emails from public.contatos_cliente k
       where k.cliente_id = o.id order by k.principal desc, k.criado_em limit 1
    ) k on true
    left join lateral (
      select string_agg(r.nome, ', ' order by r.nome) as nomes
        from public.cliente_corretores cc join public.corretores r on r.id = cc.corretor_id
       where cc.cliente_id = o.id
    ) cr on true
   where o.dia between p_inicio and p_fim and o.anos >= 0
   order by o.dia, lower(o.nome);
$$;
revoke all on function public.aniversariantes(date, date) from public, anon;
grant execute on function public.aniversariantes(date, date) to authenticated;

-- Empresas que ainda não têm a data de fundação (para a rotina consultar). Só a rotina do sistema.
create or replace function public.empresas_sem_fundacao(p_limite int default 15)
returns table (id uuid, documento text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.documento from public.clientes c
   where c.tipo = 'pj' and c.data_nascimento is null and c.documento ~ '^[0-9]{14}$'
     and (c.cnpj_consultado_em is null or c.cnpj_consultado_em < now() - interval '30 days')
   order by c.cnpj_consultado_em nulls first, c.criado_em
   limit least(greatest(p_limite, 1), 50);
$$;
revoke all on function public.empresas_sem_fundacao(int) from public, anon, authenticated;
grant execute on function public.empresas_sem_fundacao(int) to service_role;

-- Grava o resultado da consulta: a data só entra se o cadastro ainda estiver sem ela.
create or replace function public.gravar_fundacao(p_cliente uuid, p_data date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.origem', 'sistema', true);
  update public.clientes
     set data_nascimento = coalesce(data_nascimento, p_data), cnpj_consultado_em = now()
   where id = p_cliente and tipo = 'pj';
end;
$$;
revoke all on function public.gravar_fundacao(uuid, date) from public, anon, authenticated;
grant execute on function public.gravar_fundacao(uuid, date) to service_role;

-- A cada 10 minutos, se houver empresa sem data, o banco chama a rota que consulta a Receita.
create or replace function public.rotina_datas_fundacao()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := seguranca.segredo('url_app');
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  if v_url is null or not exists (select 1 from public.empresas_sem_fundacao(1)) then
    return false;
  end if;
  perform net.http_post(
    url := v_url || '/api/rotinas/datas-fundacao',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rotina-segredo', seguranca.segredo('rotina_segredo')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
  return true;
end;
$$;
revoke all on function public.rotina_datas_fundacao() from public, anon;
grant execute on function public.rotina_datas_fundacao() to authenticated;

select cron.schedule('bussola-datas-fundacao', '*/10 * * * *', $$select public.rotina_datas_fundacao()$$);
