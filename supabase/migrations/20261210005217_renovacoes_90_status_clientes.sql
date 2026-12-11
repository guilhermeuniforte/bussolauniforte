-- =====================================================================================
-- Módulo 28 — Renovações dos próximos 90 dias e cliente ativo/inativo automático (D155, D156)
-- =====================================================================================

-- ---------------------------------------------------------------- Renovações (D155)
-- Garante a renovação de toda apólice que vence nos próximos 90 dias (emitida, não cancelada e
-- ainda não renovada por outra apólice). Roda agora e todo dia.
create or replace function seguranca.garantir_renovacoes_90_dias()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v int := 0;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  for r in
    select a.id from public.apolices a
     where a.cancelada_em is null and a.fim_vigencia between v_hoje and v_hoje + 90
       and not exists (select 1 from public.renovacoes x where x.apolice_id = a.id)
       and not exists (select 1 from public.apolices n where n.apolice_anterior_id = a.id and n.cancelada_em is null)
  loop
    perform seguranca.criar_renovacao_interna(r.id, true);
    v := v + 1;
  end loop;
  return v;
end;
$$;
revoke all on function seguranca.garantir_renovacoes_90_dias() from public, anon, authenticated;

-- Lista da aba Renovações: apólices que vencem de hoje até p_dias, da mais próxima à mais distante,
-- com a etapa e o resumo do histórico (RLS vale).
create or replace function public.renovacoes_proximas(p_dias int default 90)
returns table (
  apolice_id uuid, renovacao_id uuid, cliente_id uuid, cliente_nome text, ramo text, seguradora text,
  numero_apolice text, fim_vigencia date, dias int, premio_total numeric, etapa text, corretores text,
  andamento_id uuid, movimentos bigint, ultimo_resumo text, ultimo_em timestamptz
)
language sql
stable
set search_path = ''
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d)
  select a.id, rn.id, c.id, c.nome, r.nome, s.nome, a.numero_apolice, a.fim_vigencia, a.fim_vigencia - hoje.d,
         a.premio_total, coalesce(rn.etapa, 'a_iniciar'),
         (select string_agg(co.nome, ', ' order by co.nome)
            from public.cliente_corretores cc join public.corretores co on co.id = cc.corretor_id
           where cc.cliente_id = c.id),
         an.id,
         (select count(*) from public.andamento_movimentos m where m.andamento_id = an.id),
         (select m.resumo from public.andamento_movimentos m where m.andamento_id = an.id order by m.quando desc limit 1),
         an.ultimo_movimento_em
    from hoje, public.apolices a
    join public.clientes c on c.id = a.cliente_id
    join public.ramos r on r.id = a.ramo_id
    join public.seguradoras s on s.id = a.seguradora_id
    left join public.renovacoes rn on rn.apolice_id = a.id
    left join lateral (
      select x.id, x.ultimo_movimento_em from public.andamentos x
       where x.tipo = 'renovacao' and (x.apolice_id = a.id or x.renovacao_id = rn.id)
       order by (x.situacao = 'aberto') desc, x.ultimo_movimento_em desc limit 1
    ) an on true
   where a.cancelada_em is null
     and a.fim_vigencia between hoje.d and hoje.d + least(greatest(coalesce(p_dias, 90), 1), 366)
     and not exists (select 1 from public.apolices n where n.apolice_anterior_id = a.id and n.cancelada_em is null)
   order by a.fim_vigencia, c.nome
$$;
revoke all on function public.renovacoes_proximas(int) from public, anon;
grant execute on function public.renovacoes_proximas(int) to authenticated;

-- Anotação na renovação: entra no histórico (caso de renovação da apólice, criado se preciso).
create or replace function public.renovacao_anotar(p_apolice uuid, p_texto text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(p_apolice)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if coalesce(trim(p_texto), '') = '' then
    raise exception 'Escreva o andamento.' using errcode = '22023';
  end if;
  return seguranca.andamento_registrar(jsonb_build_object(
    'tipo', 'renovacao', 'apolice_id', p_apolice,
    'titulo', 'Renovação ' || coalesce((select numero_apolice from public.apolices where id = p_apolice), ''),
    'mov_tipo', 'nota', 'usuario_id', auth.uid(), 'resumo', left(trim(p_texto), 600), 'origem', 'manual'));
end;
$$;
revoke all on function public.renovacao_anotar(uuid, text) from public, anon;
grant execute on function public.renovacao_anotar(uuid, text) to authenticated;

-- Os e-mails de renovação passam a mover a etapa da renovação.
create or replace function seguranca.andamento_registrar(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text := p ->> 'tipo';
  v_cli uuid := nullif(p ->> 'cliente_id', '')::uuid;
  v_ap uuid := nullif(p ->> 'apolice_id', '')::uuid;
  v_sin uuid := nullif(p ->> 'sinistro_id', '')::uuid;
  v_ref text := nullif(left(trim(p ->> 'referencia'), 120), '');
  v_quando timestamptz := coalesce(nullif(p ->> 'quando', '')::timestamptz, now());
  v_resumo text := left(trim(p ->> 'resumo'), 600);
  v_id uuid;
begin
  if v_tipo not in ('endosso', 'renovacao', 'cotacao', 'sinistro') or coalesce(v_resumo, '') = '' then
    return null;
  end if;
  if v_sin is not null then
    select s.apolice_id, s.cliente_id into v_ap, v_cli from public.sinistros s where s.id = v_sin;
  end if;
  if v_ap is not null and v_cli is null then
    select a.cliente_id into v_cli from public.apolices a where a.id = v_ap;
  end if;

  select a.id into v_id from public.andamentos a
   where a.situacao = 'aberto' and a.tipo = v_tipo
     and ((v_sin is not null and a.sinistro_id = v_sin)
       or (v_sin is null and v_ap is not null and a.apolice_id = v_ap)
       or (v_ap is null and v_cli is not null and a.cliente_id = v_cli and a.apolice_id is null)
       or (v_cli is null and v_ref is not null and a.cliente_id is null and a.referencia = v_ref))
   order by (a.sinistro_id is not distinct from v_sin) desc, a.ultimo_movimento_em desc
   limit 1;

  if v_id is null then
    insert into public.andamentos (tipo, titulo, cliente_id, apolice_id, sinistro_id, renovacao_id, referencia,
                                   origem, ultimo_movimento_em, criado_por)
    values (v_tipo, coalesce(seguranca.assunto_limpo(p ->> 'titulo'), '(sem assunto)'), v_cli, v_ap, v_sin,
            case when v_tipo = 'renovacao' and v_ap is not null
                 then (select r.id from public.renovacoes r where r.apolice_id = v_ap) end,
            v_ref, coalesce(p ->> 'origem', 'manual'), v_quando, nullif(p ->> 'usuario_id', '')::uuid)
    returning id into v_id;
  else
    update public.andamentos a
       set sinistro_id = coalesce(a.sinistro_id, v_sin), apolice_id = coalesce(a.apolice_id, v_ap),
           cliente_id = coalesce(a.cliente_id, v_cli)
     where a.id = v_id and (a.sinistro_id is null and v_sin is not null or a.apolice_id is null and v_ap is not null);
  end if;

  -- O mesmo e-mail chega nas caixas de várias pessoas: entra uma vez só.
  if exists (select 1 from public.andamento_movimentos m
              where m.andamento_id = v_id and m.quando = v_quando and m.resumo = v_resumo) then
    return v_id;
  end if;
  insert into public.andamento_movimentos (andamento_id, quando, tipo, pessoa, usuario_id, resumo, id_externo)
  values (v_id, v_quando, coalesce(p ->> 'mov_tipo', 'nota'), left(p ->> 'pessoa', 300),
          nullif(p ->> 'usuario_id', '')::uuid, v_resumo, nullif(p ->> 'id_externo', ''))
  on conflict (andamento_id, id_externo) do nothing;
  update public.andamentos set ultimo_movimento_em = greatest(ultimo_movimento_em, v_quando) where id = v_id;

  -- Renovação: os e-mails movem a etapa (Módulo 28). 'Renovada', 'Perdida' e 'Não renovar' são à mão.
  if v_tipo = 'renovacao' and v_ap is not null then
    update public.andamentos a
       set renovacao_id = coalesce(a.renovacao_id, (select r.id from public.renovacoes r where r.apolice_id = v_ap))
     where a.id = v_id and a.renovacao_id is null;
    if coalesce(p ->> 'mov_tipo', 'nota') in ('recebido', 'enviado') then
      update public.renovacoes r
         set etapa = case
               when coalesce(p ->> 'mov_tipo', '') = 'enviado'
                    and (coalesce(p ->> 'titulo', '') ~* 'proposta' or v_resumo ~* 'proposta') then 'proposta_enviada'
               when r.etapa = 'a_iniciar' then 'em_cotacao'
               else r.etapa end
       where r.apolice_id = v_ap and r.etapa in ('a_iniciar', 'em_cotacao');
    end if;
  end if;
  return v_id;
end;
$$;
revoke all on function seguranca.andamento_registrar(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------- Cliente ativo/inativo (D156)
-- Ativo: tem apólice não cancelada vigente (ou vencida há até 30 dias) ou operação de crédito/
-- consórcio que não foi recusada nem cancelada. Sem isso: inativo (prospect continua prospect).
create or replace function seguranca.status_automatico_cliente(p_cliente uuid, p_atual text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.apolices a
                  where a.cliente_id = p_cliente and a.cancelada_em is null
                    and a.fim_vigencia >= (now() at time zone 'America/Sao_Paulo')::date - 30)
      or exists (select 1 from public.operacoes_financeiras o
                  where o.cliente_id = p_cliente and o.etapa not in ('recusada', 'cancelada'))
    then 'ativo'
    when p_atual = 'prospect' then 'prospect'
    else 'inativo' end
$$;
revoke all on function seguranca.status_automatico_cliente(uuid, text) from public, anon, authenticated;

create or replace function seguranca.atualizar_status_cliente(p_cliente uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_cliente is null then return; end if;
  perform set_config('app.origem', 'sistema', true);
  update public.clientes c
     set status = seguranca.status_automatico_cliente(c.id, c.status)
   where c.id = p_cliente and c.status is distinct from seguranca.status_automatico_cliente(c.id, c.status);
end;
$$;
revoke all on function seguranca.atualizar_status_cliente(uuid) from public, anon, authenticated;

create or replace function seguranca.status_cliente_apos_produto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform seguranca.atualizar_status_cliente(new.cliente_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and (tg_op = 'DELETE' or old.cliente_id is distinct from new.cliente_id) then
    perform seguranca.atualizar_status_cliente(old.cliente_id);
  end if;
  return null;
end;
$$;
revoke all on function seguranca.status_cliente_apos_produto() from public, anon, authenticated;
create trigger apolices_status_cliente after insert or update of cliente_id, cancelada_em, fim_vigencia or delete
  on public.apolices for each row execute function seguranca.status_cliente_apos_produto();
create trigger operacoes_status_cliente after insert or update of cliente_id, etapa or delete
  on public.operacoes_financeiras for each row execute function seguranca.status_cliente_apos_produto();

-- Todo dia: apólices que passaram de 30 dias vencidas deixam o cliente inativo, e as renovações
-- dos próximos 90 dias são garantidas.
create or replace function public.rotina_status_clientes()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status int;
  v_renov int;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  perform set_config('app.origem', 'sistema', true);
  update public.clientes c
     set status = seguranca.status_automatico_cliente(c.id, c.status)
   where c.status is distinct from seguranca.status_automatico_cliente(c.id, c.status);
  get diagnostics v_status = row_count;
  v_renov := seguranca.garantir_renovacoes_90_dias();
  return jsonb_build_object('status_alterados', v_status, 'renovacoes_criadas', v_renov);
end;
$$;
revoke all on function public.rotina_status_clientes() from public, anon;
grant execute on function public.rotina_status_clientes() to authenticated;

select cron.schedule('bussola-status-clientes', '17 9 * * *', $$select public.rotina_status_clientes()$$);

-- Agora: acerta o status de todos e cria as renovações que faltam.
select public.rotina_status_clientes();
