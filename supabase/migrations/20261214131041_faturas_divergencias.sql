-- Módulo 34 — Faturas fora do padrão (14/12/2026, D168).
--
-- Cada fatura de transporte é comparada com os outros meses da mesma apólice: a referência é a
-- mediana dos meses ANTERIORES (se houver 2 ou mais); senão, a dos demais meses da apólice (2 ou
-- mais). Fica "fora do padrão" se for até 35% da referência (abaixo) ou 2,8 vezes ou mais (acima).
-- Referência abaixo de R$ 300 não conta (apólice de prêmio mínimo). Quem confere marca
-- "conferida" e ela sai da lista. Faturas novas fora do padrão avisam os corretores da apólice.

alter table public.faturas
  add column divergencia text check (divergencia in ('abaixo', 'acima')),
  add column divergencia_referencia numeric(14, 2),
  add column divergencia_conferida_em timestamptz,
  add column divergencia_conferida_por uuid references public.perfis (id) on delete set null,
  add column divergencia_observacao text check (length(divergencia_observacao) <= 500);

create index faturas_divergencia_idx on public.faturas (divergencia) where divergencia is not null;

create or replace function seguranca.reavaliar_divergencias_apolice(p_apolice uuid, p_avisar boolean default true)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  f record;
  v_ref numeric;
  v_div text;
  v_novas int := 0;
  c record;
begin
  for f in
    select x.id, x.competencia, x.valor, x.divergencia as antes, x.divergencia_conferida_em
      from public.faturas x
     where x.apolice_id = p_apolice and x.situacao = 'enviada' and x.valor is not null
  loop
    select case when count(*) filter (where y.competencia < f.competencia) >= 2
                then percentile_cont(0.5) within group (order by y.valor) filter (where y.competencia < f.competencia)
                when count(*) >= 2 then percentile_cont(0.5) within group (order by y.valor)
           end
      into v_ref
      from public.faturas y
     where y.apolice_id = p_apolice and y.id <> f.id and y.situacao = 'enviada' and y.valor is not null;

    v_div := case when v_ref is null or v_ref < 300 then null
                  when f.valor <= v_ref * 0.35 then 'abaixo'
                  when f.valor >= v_ref * 2.8 then 'acima' end;

    update public.faturas
       set divergencia = v_div,
           divergencia_referencia = case when v_div is null then null else round(v_ref, 2) end,
           -- Mudou o motivo (ou deixou de divergir): a conferência anterior não vale mais.
           divergencia_conferida_em = case when v_div is distinct from f.antes then null else divergencia_conferida_em end,
           divergencia_conferida_por = case when v_div is distinct from f.antes then null else divergencia_conferida_por end
     where id = f.id
       and (divergencia is distinct from v_div
            or divergencia_referencia is distinct from case when v_div is null then null else round(v_ref, 2) end);

    if v_div is not null and f.antes is null then
      v_novas := v_novas + 1;
      if p_avisar then
        for c in
          select ac.corretor_id, cl.nome as cliente, r.nome as ramo
            from public.apolices a
            join public.clientes cl on cl.id = a.cliente_id
            join public.ramos r on r.id = a.ramo_id
            join public.apolice_corretores ac on ac.apolice_id = a.id
           where a.id = p_apolice
        loop
          perform seguranca.notificar(
            c.corretor_id, 'sistema', 'Fatura fora do padrão',
            left(format('%s %s — %s: R$ %s, o normal é R$ %s.', c.cliente, c.ramo, to_char(f.competencia, 'MM/YYYY'),
                        to_char(f.valor, 'FM999G999G990D00'), to_char(v_ref, 'FM999G999G990D00')), 500),
            '/faturamento?aba=divergencias', format('fatura:%s:divergencia', f.id), 'fatura:divergencia');
        end loop;
      end if;
    end if;
  end loop;
  return v_novas;
end;
$function$;
revoke all on function seguranca.reavaliar_divergencias_apolice(uuid, boolean) from public, anon, authenticated;

-- Sempre que entra uma fatura ou muda o valor, reavalia a apólice inteira.
create or replace function seguranca.divergencia_apos_fatura()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if pg_trigger_depth() = 1 then
    perform seguranca.reavaliar_divergencias_apolice(coalesce(new.apolice_id, old.apolice_id), true);
  end if;
  return null;
end;
$function$;
revoke all on function seguranca.divergencia_apos_fatura() from public, anon, authenticated;
create trigger faturas_divergencia after insert or delete or update of valor, situacao on public.faturas
  for each row execute function seguranca.divergencia_apos_fatura();

-- Lista para a aba "Divergências" do Faturamento (RLS de faturas vale: roda com a sessão).
create or replace function public.faturas_divergentes(p_conferidas boolean default false)
returns table(id uuid, apolice_id uuid, cliente_id uuid, cliente_nome text, numero_apolice text, seguradora text,
              ramo text, competencia date, valor numeric, referencia numeric, divergencia text, variacao numeric,
              historico jsonb, email_link text, conferida_em timestamptz, conferida_por text, observacao text)
language sql
stable
set search_path to ''
as $function$
  select f.id, a.id, c.id, c.nome, a.numero_apolice, s.nome, r.nome, f.competencia, f.valor,
         f.divergencia_referencia, f.divergencia,
         round((f.valor / nullif(f.divergencia_referencia, 0) - 1) * 100, 0),
         (select jsonb_agg(jsonb_build_object('competencia', h.competencia, 'valor', h.valor) order by h.competencia)
            from public.faturas h where h.apolice_id = f.apolice_id and h.situacao = 'enviada' and h.valor is not null),
         coalesce(f.email_links ->> (auth.uid())::text, f.email_link),
         f.divergencia_conferida_em, p.nome, f.divergencia_observacao
    from public.faturas f
    join public.apolices a on a.id = f.apolice_id
    join public.clientes c on c.id = a.cliente_id
    join public.seguradoras s on s.id = a.seguradora_id
    join public.ramos r on r.id = a.ramo_id
    left join public.perfis p on p.id = f.divergencia_conferida_por
   where f.divergencia is not null
     and (p_conferidas or f.divergencia_conferida_em is null)
   order by f.divergencia_conferida_em nulls first, f.competencia desc, c.nome;
$function$;
revoke all on function public.faturas_divergentes(boolean) from public, anon;
grant execute on function public.faturas_divergentes(boolean) to authenticated;

-- Marcar como conferida (ou desfazer). Quem vê a fatura pode conferir.
create or replace function public.fatura_conferir_divergencia(p_fatura uuid, p_conferida boolean, p_observacao text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.faturas f join public.apolices a on a.id = f.apolice_id
                  where f.id = p_fatura and seguranca.pode_ver_cliente(a.cliente_id)) then
    raise exception 'Fatura não encontrada.' using errcode = 'P0002';
  end if;
  update public.faturas
     set divergencia_conferida_em = case when p_conferida then now() end,
         divergencia_conferida_por = case when p_conferida then auth.uid() end,
         divergencia_observacao = left(nullif(trim(coalesce(p_observacao, '')), ''), 500)
   where id = p_fatura and divergencia is not null;
end;
$function$;
revoke all on function public.fatura_conferir_divergencia(uuid, boolean, text) from public, anon;
grant execute on function public.fatura_conferir_divergencia(uuid, boolean, text) to authenticated;

-- Análise das faturas que já existem (sem avisar: elas aparecem na aba Divergências).
do $$
declare r record;
begin
  for r in select distinct apolice_id from public.faturas where valor is not null loop
    perform seguranca.reavaliar_divergencias_apolice(r.apolice_id, false);
  end loop;
end $$;
