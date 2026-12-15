-- Módulo 39 — Prospect e oportunidade a partir dos e-mails (15/12/2026, D173).
-- E-mail de cotação, proposta, efetivação ou apólice emitida de uma empresa que não está no
-- Bússola: o sistema consulta o CNPJ citado e, se a razão social bate com o assunto, cadastra a
-- empresa como prospect e abre uma oportunidade "seguro novo" em Prospecções. A etapa acompanha
-- os e-mails. Quando a apólice é cadastrada, a oportunidade vira ganha (e o cliente fica ativo
-- pela regra de status já existente).

-- Cadastra o prospect (devolve o cliente que já tiver o mesmo documento).
create or replace function public.email_criar_prospect(p_usuario uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc text := upper(regexp_replace(coalesce(p ->> 'documento', ''), '[^0-9A-Za-z]', '', 'g'));
  v_id uuid;
  v_corretor uuid := coalesce(
    (select x.id from public.perfis x where lower(x.email) = lower(p ->> 'remetente') and x.ativo limit 1), p_usuario);
begin
  if length(v_doc) <> 14 or coalesce(trim(p ->> 'nome'), '') = '' then
    return null;
  end if;
  select c.id into v_id from public.clientes c where c.documento = v_doc limit 1;
  if v_id is not null then
    return v_id;
  end if;
  perform seguranca.agir_como(p_usuario);
  insert into public.clientes (tipo, nome, nome_fantasia, documento, email, telefone, cnae, status, origem,
                               corretor_responsavel_id, criado_por, observacoes)
  values ('pj', left(trim(p ->> 'nome'), 200), nullif(left(trim(coalesce(p ->> 'nome_fantasia', '')), 200), ''), v_doc,
          nullif(lower(trim(coalesce(p ->> 'email', ''))), ''), nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), ''),
          nullif(left(coalesce(p ->> 'cnae', ''), 200), ''), 'prospect', 'prospeccao', v_corretor, p_usuario,
          left('Prospect cadastrado pelo e-mail: ' || coalesce(p ->> 'assunto', ''), 1000))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.email_criar_prospect(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.email_criar_prospect(uuid, jsonb) to service_role;

-- Abre ou avança a oportunidade "seguro novo" de um prospect (a etapa só anda para frente).
create or replace function public.email_oportunidade_prospect(p_usuario uuid, p_cliente uuid, p_etapa text,
                                                              p_remetente text, p_titulo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordem text[] := array['lead', 'qualificacao', 'cotacao', 'proposta_enviada', 'negociacao'];
  v_id uuid;
  v_etapa text;
  v_corretor uuid := coalesce(
    (select x.id from public.perfis x where lower(x.email) = lower(p_remetente) and x.ativo limit 1), p_usuario);
begin
  if p_etapa <> all (v_ordem)
     or not exists (select 1 from public.clientes c where c.id = p_cliente and c.status = 'prospect') then
    return null;
  end if;
  perform seguranca.agir_como(p_usuario);
  select o.id, o.etapa into v_id, v_etapa from public.oportunidades o
   where o.cliente_id = p_cliente and o.tipo = 'seguro_novo' and o.etapa not in ('ganha', 'perdida')
   order by o.criado_em desc limit 1;
  if v_id is null then
    insert into public.oportunidades (cliente_id, corretor_id, tipo, etapa, titulo, origem, criado_por, observacoes)
    values (p_cliente, v_corretor, 'seguro_novo', p_etapa, nullif(left(trim(coalesce(p_titulo, '')), 160), ''),
            'uniforte', p_usuario, 'Aberta pelo Bússola a partir dos e-mails.')
    returning id into v_id;
  elsif array_position(v_ordem, p_etapa) > coalesce(array_position(v_ordem, v_etapa), 0) then
    update public.oportunidades set etapa = p_etapa where id = v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.email_oportunidade_prospect(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.email_oportunidade_prospect(uuid, uuid, text, text, text) to service_role;

-- Apólice nova (não renovação) cadastrada: a oportunidade aberta do cliente (do mesmo ramo, ou
-- sem ramo) vira ganha.
create or replace function seguranca.oportunidade_ganha_por_apolice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.apolice_anterior_id is not null then
    return null; -- renovação não fecha oportunidade de seguro novo
  end if;
  update public.oportunidades o
     set etapa = 'ganha', apolice_id = new.id
   where o.id = (select x.id from public.oportunidades x
                  where x.cliente_id = new.cliente_id and x.etapa not in ('ganha', 'perdida')
                    and x.tipo in ('seguro_novo', 'venda_cruzada')
                    and (x.ramo_id is null or x.ramo_id = new.ramo_id)
                  order by (x.ramo_id is not distinct from new.ramo_id) desc, x.criado_em
                  limit 1);
  return null;
end;
$$;
revoke all on function seguranca.oportunidade_ganha_por_apolice() from public, anon, authenticated;
create trigger apolices_oportunidade_ganha after insert on public.apolices
  for each row execute function seguranca.oportunidade_ganha_por_apolice();
