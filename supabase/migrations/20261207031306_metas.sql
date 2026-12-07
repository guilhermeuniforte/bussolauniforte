-- Módulo 12 — Metas. Qualquer usuário define metas para qualquer usuário (ou para a equipe); fica
-- registrado quem criou e o dono é avisado. O realizado é calculado a partir dos dados do sistema
-- (comissão, prêmio, apólices novas, renovações, oportunidades, crédito) ou lançado à mão.

create table public.metas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references public.perfis (id) on delete cascade, -- nulo = meta da equipe
  titulo text check (length(titulo) <= 120),
  indicador text not null check (indicador in (
    'comissao_prevista', 'comissao_recebida', 'premio_novo', 'apolices_novas', 'renovacoes',
    'oportunidades_ganhas', 'credito_volume', 'credito_comissao', 'manual')),
  inicio date not null,
  fim date not null,
  valor_alvo numeric(14, 2) not null check (valor_alvo > 0),
  observacoes text check (length(observacoes) <= 1000),
  ativa boolean not null default true,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim >= inicio),
  check (fim - inicio <= 366)
);
create index metas_usuario_idx on public.metas (usuario_id, fim);
create index metas_periodo_idx on public.metas (inicio, fim);
comment on table public.metas is 'Metas por usuário (ou equipe, usuario_id nulo). Qualquer um define para qualquer um (decisão do Guilherme).';

-- Lançamentos das metas manuais (ex.: visitas feitas, indicações).
create table public.meta_lancamentos (
  id uuid primary key default gen_random_uuid(),
  meta_id uuid not null references public.metas (id) on delete cascade,
  data date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  valor numeric(14, 2) not null check (valor <> 0),
  descricao text check (length(descricao) <= 300),
  usuario_id uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now()
);
create index meta_lancamentos_meta_idx on public.meta_lancamentos (meta_id, data);

alter table public.metas enable row level security;
create policy "metas: usuários ativos leem" on public.metas
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "metas: usuários ativos criam" on public.metas
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "metas: usuários ativos alteram" on public.metas
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "metas: quem criou ou admin exclui" on public.metas
  for delete to authenticated using (criado_por = (select auth.uid()) or (select seguranca.eh_admin()));

alter table public.meta_lancamentos enable row level security;
create policy "meta_lancamentos: usuários ativos leem" on public.meta_lancamentos
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "meta_lancamentos: usuários ativos lançam" on public.meta_lancamentos
  for insert to authenticated with check ((select seguranca.usuario_ativo()) and usuario_id = (select auth.uid()));
create policy "meta_lancamentos: autor ou admin exclui" on public.meta_lancamentos
  for delete to authenticated using (usuario_id = (select auth.uid()) or (select seguranca.eh_admin()));

create trigger metas_auditoria after insert or update or delete on public.metas
  for each row execute function seguranca.registrar_auditoria();
create trigger metas_atualizado_em before update on public.metas
  for each row execute function seguranca.tocar_atualizado_em();
create trigger meta_lancamentos_auditoria after insert or update or delete on public.meta_lancamentos
  for each row execute function seguranca.registrar_auditoria();

-- Meta definida (ou mudada) por outra pessoa: aviso para o dono.
create or replace function seguranca.avisar_meta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_autor text;
begin
  if new.usuario_id is null or new.usuario_id = auth.uid() or auth.uid() is null then
    return null;
  end if;
  if tg_op = 'UPDATE' and (old.valor_alvo, old.inicio, old.fim, old.indicador, old.usuario_id)
                          is not distinct from (new.valor_alvo, new.inicio, new.fim, new.indicador, new.usuario_id) then
    return null;
  end if;
  select split_part(nome, ' ', 1) into v_autor from public.perfis where id = auth.uid();
  perform seguranca.notificar(new.usuario_id, 'sistema',
    case when tg_op = 'INSERT' or old.usuario_id is distinct from new.usuario_id then 'Nova meta para você' else 'Sua meta foi alterada' end,
    format('%s definiu: %s (%s a %s).', coalesce(v_autor, 'Alguém'), coalesce(new.titulo, 'meta'),
           to_char(new.inicio, 'DD/MM/YYYY'), to_char(new.fim, 'DD/MM/YYYY')),
    '/metas', format('meta:%s:%s', new.id, extract(epoch from new.atualizado_em)::bigint), null, now());
  return null;
end;
$$;
revoke all on function seguranca.avisar_meta() from public, anon;
create trigger metas_avisar after insert or update on public.metas
  for each row execute function seguranca.avisar_meta();

-- =====================================================================================
-- Realizado de cada indicador, para um usuário (ou a equipe, p_usuario nulo), no período.
-- Prêmio e comissão de seguro: a parte de cada corretor segue a divisão da apólice.
-- =====================================================================================
create or replace function public.valor_indicador(p_indicador text, p_usuario uuid, p_inicio date, p_fim date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select round(coalesce(case p_indicador
    when 'comissao_prevista' then coalesce((
      select sum(cc.valor) from public.comissao_corretores cc join public.comissoes k on k.id = cc.comissao_id
       where k.status <> 'cancelada' and k.competencia between date_trunc('month', p_inicio)::date and p_fim
         and (p_usuario is null or cc.corretor_id = p_usuario)), 0)
      + coalesce((select sum(cc.valor) from public.comissao_credito_corretores cc join public.comissoes_credito k on k.id = cc.comissao_id
       where k.status <> 'cancelada' and k.competencia between date_trunc('month', p_inicio)::date and p_fim
         and (p_usuario is null or cc.corretor_id = p_usuario)), 0)
    when 'comissao_recebida' then coalesce((
      select sum(cc.valor) from public.comissao_corretores cc join public.comissoes k on k.id = cc.comissao_id
       where k.status in ('recebida', 'divergente') and k.data_recebimento between p_inicio and p_fim
         and (p_usuario is null or cc.corretor_id = p_usuario)), 0)
      + coalesce((select sum(cc.valor) from public.comissao_credito_corretores cc join public.comissoes_credito k on k.id = cc.comissao_id
       where k.status in ('recebida', 'divergente') and k.data_recebimento between p_inicio and p_fim
         and (p_usuario is null or cc.corretor_id = p_usuario)), 0)
    when 'premio_novo' then (
      select sum(a.premio_liquido * case when p_usuario is null then 1 else
               coalesce((select ac.percentual from public.apolice_corretores ac where ac.apolice_id = a.id and ac.corretor_id = p_usuario), 0)
               / nullif((select sum(x.percentual) from public.apolice_corretores x where x.apolice_id = a.id), 0) end)
        from public.apolices a
       where a.apolice_anterior_id is null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or exists (select 1 from public.apolice_corretores ac where ac.apolice_id = a.id and ac.corretor_id = p_usuario)))
    when 'apolices_novas' then (
      select count(distinct a.id) from public.apolices a
        join public.apolice_corretores ac on ac.apolice_id = a.id
       where a.apolice_anterior_id is null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or ac.corretor_id = p_usuario))
    when 'renovacoes' then (
      select count(distinct r.id) from public.renovacoes r
        left join public.renovacao_responsaveis rr on rr.renovacao_id = r.id
       where r.etapa = 'renovada' and (r.concluida_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
         and (p_usuario is null or rr.corretor_id = p_usuario))
    when 'oportunidades_ganhas' then (
      select count(*) from public.oportunidades o
       where o.etapa = 'ganha' and (o.concluida_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
         and (p_usuario is null or o.corretor_id = p_usuario))
    when 'credito_volume' then (
      select sum(case o.base_comissao when 'carta' then o.valor_carta else o.valor_liberado end) from public.operacoes_financeiras o
       where o.etapa in ('contratada', 'contemplada', 'liberada') and o.data_contratacao between p_inicio and p_fim
         and (p_usuario is null or exists (select 1 from public.operacao_corretores oc where oc.operacao_id = o.id and oc.corretor_id = p_usuario)))
    when 'credito_comissao' then (
      select sum(cc.valor) from public.comissao_credito_corretores cc join public.comissoes_credito k on k.id = cc.comissao_id
       where k.status <> 'cancelada' and k.competencia between date_trunc('month', p_inicio)::date and p_fim
         and (p_usuario is null or cc.corretor_id = p_usuario))
  end, 0), 2);
$$;
revoke all on function public.valor_indicador(text, uuid, date, date) from public, anon;
grant execute on function public.valor_indicador(text, uuid, date, date) to authenticated;

-- Metas com o realizado, o percentual e o ritmo (quanto deveria ter feito até hoje).
create or replace function public.metas_com_progresso(p_situacao text default 'atuais', p_usuario uuid default null)
returns table (
  id uuid, usuario_id uuid, usuario text, titulo text, indicador text, inicio date, fim date, valor_alvo numeric,
  realizado numeric, percentual numeric, esperado_hoje numeric, observacoes text, ativa boolean,
  criado_por uuid, criado_por_nome text, criado_em timestamptz
)
language sql
stable
set search_path = ''
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  base as (
    select m.*, case when m.indicador = 'manual'
                     then coalesce((select sum(l.valor) from public.meta_lancamentos l where l.meta_id = m.id), 0)
                     else public.valor_indicador(m.indicador, m.usuario_id, m.inicio, m.fim) end as realizado
      from public.metas m, hoje
     where (p_usuario is null or m.usuario_id = p_usuario or m.usuario_id is null)
       and case p_situacao
             when 'atuais' then m.ativa and m.fim >= hoje.d - 7 and m.inicio <= hoje.d + 62
             when 'encerradas' then m.fim < hoje.d
             else true end
  )
  select b.id, b.usuario_id, coalesce(p.nome, 'Equipe'), b.titulo, b.indicador, b.inicio, b.fim, b.valor_alvo,
         b.realizado, round(100 * b.realizado / b.valor_alvo, 1),
         round(b.valor_alvo * least(1, greatest(0, (hoje.d - b.inicio + 1)::numeric / (b.fim - b.inicio + 1))), 2),
         b.observacoes, b.ativa, b.criado_por, a.nome, b.criado_em
    from base b
    cross join hoje
    left join public.perfis p on p.id = b.usuario_id
    left join public.perfis a on a.id = b.criado_por
   order by b.usuario_id nulls first, b.fim, b.indicador
   limit 500;
$$;
revoke all on function public.metas_com_progresso(text, uuid) from public, anon;
grant execute on function public.metas_com_progresso(text, uuid) to authenticated;

-- Rotina diária (06:10): meta atingida avisa o dono (ou toda a equipe) uma vez.
create or replace function public.rotina_metas()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exec bigint;
  v_avisos int := 0;
  m record;
  u uuid;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina) values ('metas') returning id into v_exec;
  for m in select * from public.metas_com_progresso('atuais') where percentual >= 100 loop
    for u in select m.usuario_id where m.usuario_id is not null
             union select id from public.perfis where ativo and m.usuario_id is null loop
      if seguranca.notificar(u, 'sistema', 'Meta atingida!',
           format('%s: %s%% de %s.', coalesce(m.titulo, m.usuario), m.percentual, to_char(m.fim, 'DD/MM/YYYY')),
           '/metas', format('meta:atingida:%s', m.id), null,
           (((now() at time zone 'America/Sao_Paulo')::date + time '06:10') at time zone 'America/Sao_Paulo')) is not null then
        v_avisos := v_avisos + 1;
      end if;
    end loop;
  end loop;
  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso', detalhes = jsonb_build_object('avisos', v_avisos)
   where id = v_exec;
  return jsonb_build_object('avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_metas() from public, anon;
grant execute on function public.rotina_metas() to authenticated;

select cron.schedule('bussola-metas-diaria', '10 9 * * *', $$select public.rotina_metas()$$);
