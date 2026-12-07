-- Módulo 10 — Tarefas, agenda e reuniões.
-- Tarefas: todos veem tudo (D04). Agenda: compromissos pessoais/privados só para o dono, inclusive
-- para o admin (D05); os outros veem "Ocupado" (agenda_ocupado). A auditoria guarda eventos
-- privados sem conteúdo (D12): o trigger genérico já zera os dados quando privado = true.

-- =====================================================================================
-- Agenda
-- =====================================================================================
create table public.compromissos (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  titulo text not null check (length(trim(titulo)) between 1 and 200),
  descricao text check (length(descricao) <= 3000),
  tipo text not null default 'reuniao' check (tipo in ('reuniao', 'visita', 'ligacao', 'evento', 'pessoal')),
  privado boolean not null default false,
  inicio timestamptz not null,
  fim timestamptz not null,
  dia_inteiro boolean not null default false,
  local text check (length(local) <= 300),
  link text check (length(link) <= 500),
  cliente_id uuid references public.clientes (id) on delete set null,
  oportunidade_id uuid references public.oportunidades (id) on delete set null,
  pauta text check (length(pauta) <= 5000),
  ata text check (length(ata) <= 20000),
  lembrete_minutos int check (lembrete_minutos between 0 and 10080),
  lembrete_em timestamptz,
  lembrete_enviado boolean not null default false,
  cancelado boolean not null default false,
  id_externo text check (length(id_externo) <= 300),
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim >= inicio),
  check (tipo <> 'pessoal' or privado),
  -- Compromisso privado não liga a cliente nem a oportunidade (não aparece em fichas de terceiros).
  check (not privado or (cliente_id is null and oportunidade_id is null))
);
create index compromissos_periodo_idx on public.compromissos (inicio, fim);
create index compromissos_dono_idx on public.compromissos (dono_id);
create index compromissos_cliente_idx on public.compromissos (cliente_id) where cliente_id is not null;
create index compromissos_lembrete_idx on public.compromissos (lembrete_em) where not lembrete_enviado and not cancelado;
comment on table public.compromissos is 'Agenda. privado = só o dono vê (D05); os outros veem "Ocupado" por agenda_ocupado().';

create table public.compromisso_participantes (
  compromisso_id uuid not null references public.compromissos (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  primary key (compromisso_id, usuario_id)
);
create index compromisso_participantes_usuario_idx on public.compromisso_participantes (usuario_id);

create or replace function seguranca.ajustar_compromisso()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.tipo = 'pessoal' then
    new.privado := true;
  end if;
  if new.privado then
    new.cliente_id := null;
    new.oportunidade_id := null;
  end if;
  if tg_op = 'INSERT' or (new.inicio, new.lembrete_minutos) is distinct from (old.inicio, old.lembrete_minutos) then
    new.lembrete_em := case when new.lembrete_minutos is null then null
                            else new.inicio - make_interval(mins => new.lembrete_minutos) end;
    new.lembrete_enviado := new.lembrete_em is null or new.lembrete_em < now() - interval '1 hour';
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_compromisso() from public, anon;
create trigger compromissos_ajustar before insert or update on public.compromissos
  for each row execute function seguranca.ajustar_compromisso();

-- Quem pode ver/editar um compromisso (privado: só o dono).
create or replace function seguranca.pode_ver_compromisso(p_compromisso uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select seguranca.usuario_ativo() and exists (
    select 1 from public.compromissos c where c.id = p_compromisso and (not c.privado or c.dono_id = auth.uid()));
$$;
revoke all on function seguranca.pode_ver_compromisso(uuid) from public, anon;
grant execute on function seguranca.pode_ver_compromisso(uuid) to authenticated;

alter table public.compromissos enable row level security;
create policy "compromissos: públicos para todos, privados só para o dono" on public.compromissos
  for select to authenticated
  using ((select seguranca.usuario_ativo()) and (not privado or dono_id = (select auth.uid())));
create policy "compromissos: usuário ativo cria (privado só para si)" on public.compromissos
  for insert to authenticated
  with check ((select seguranca.usuario_ativo()) and (not privado or dono_id = (select auth.uid())));
create policy "compromissos: públicos por qualquer um, privados só pelo dono" on public.compromissos
  for update to authenticated
  using ((select seguranca.usuario_ativo()) and (not privado or dono_id = (select auth.uid())))
  with check ((select seguranca.usuario_ativo()) and (not privado or dono_id = (select auth.uid())));
create policy "compromissos: dono ou admin exclui (privado só o dono)" on public.compromissos
  for delete to authenticated
  using (dono_id = (select auth.uid()) or (not privado and (select seguranca.eh_admin())));

alter table public.compromisso_participantes enable row level security;
create policy "compromisso_participantes: quem vê o compromisso lê" on public.compromisso_participantes
  for select to authenticated using ((select seguranca.pode_ver_compromisso(compromisso_id)));
create policy "compromisso_participantes: quem vê o compromisso inclui" on public.compromisso_participantes
  for insert to authenticated with check ((select seguranca.pode_ver_compromisso(compromisso_id)));
create policy "compromisso_participantes: quem vê o compromisso remove" on public.compromisso_participantes
  for delete to authenticated using ((select seguranca.pode_ver_compromisso(compromisso_id)));

-- Os outros veem só "Ocupado" nos compromissos privados (sem id, título, local ou descrição).
create or replace function public.agenda_ocupado(p_inicio timestamptz, p_fim timestamptz)
returns table (chave text, dono_id uuid, dono text, inicio timestamptz, fim timestamptz, dia_inteiro boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select md5(c.id::text || coalesce(auth.uid()::text, '')), c.dono_id, p.nome, c.inicio, c.fim, c.dia_inteiro
    from public.compromissos c
    join public.perfis p on p.id = c.dono_id
   where seguranca.usuario_ativo()
     and c.privado and not c.cancelado
     and c.dono_id <> auth.uid()
     and c.inicio < p_fim and c.fim > p_inicio
   order by c.inicio
   limit 1000;
$$;
revoke all on function public.agenda_ocupado(timestamptz, timestamptz) from public, anon;
grant execute on function public.agenda_ocupado(timestamptz, timestamptz) to authenticated;

-- Participante incluído recebe aviso (o próprio autor não).
create or replace function seguranca.avisar_participante()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.compromissos%rowtype;
begin
  select * into c from public.compromissos where id = new.compromisso_id;
  if c.privado or c.cancelado or new.usuario_id = auth.uid() or c.fim < now() then
    return null;
  end if;
  perform seguranca.notificar(new.usuario_id, 'tarefa', 'Você foi incluído num compromisso',
    format('%s — %s.', c.titulo, to_char(c.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI')),
    '/agenda/' || c.id, format('participante:%s:%s', c.id, new.usuario_id), null, now());
  return null;
end;
$$;
revoke all on function seguranca.avisar_participante() from public, anon;
create trigger compromisso_participantes_avisar after insert on public.compromisso_participantes
  for each row execute function seguranca.avisar_participante();

-- =====================================================================================
-- Tarefas
-- =====================================================================================
create table public.tarefas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) between 2 and 200),
  descricao text check (length(descricao) <= 3000),
  responsavel_id uuid not null references public.perfis (id) on delete restrict,
  prazo date,
  hora time,
  prioridade text not null default 'normal' check (prioridade in ('baixa', 'normal', 'alta', 'urgente')),
  status text not null default 'aberta' check (status in ('aberta', 'em_andamento', 'concluida', 'cancelada')),
  concluida_em timestamptz,
  concluida_por uuid references public.perfis (id) on delete set null,
  cliente_id uuid references public.clientes (id) on delete set null,
  apolice_id uuid references public.apolices (id) on delete set null,
  oportunidade_id uuid references public.oportunidades (id) on delete set null,
  operacao_id uuid references public.operacoes_financeiras (id) on delete set null,
  compromisso_id uuid references public.compromissos (id) on delete set null,
  recorrencia text not null default 'nenhuma' check (recorrencia in ('nenhuma', 'diaria', 'semanal', 'mensal', 'anual')),
  recorrencia_ate date,
  serie_id uuid,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (recorrencia = 'nenhuma' or prazo is not null),
  check (hora is null or prazo is not null)
);
create index tarefas_responsavel_idx on public.tarefas (responsavel_id, status, prazo);
create index tarefas_prazo_idx on public.tarefas (prazo) where status in ('aberta', 'em_andamento');
create index tarefas_cliente_idx on public.tarefas (cliente_id) where cliente_id is not null;
create index tarefas_compromisso_idx on public.tarefas (compromisso_id) where compromisso_id is not null;
create unique index tarefas_serie_prazo on public.tarefas (serie_id, prazo) where serie_id is not null;
comment on table public.tarefas is 'Tarefas (todos veem tudo, D04). Recorrente: concluir cria a próxima da série.';

-- Tarefa ligada a compromisso privado não pode existir (vazaria o compromisso).
create or replace function seguranca.ajustar_tarefa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.compromisso_id is not null
     and exists (select 1 from public.compromissos where id = new.compromisso_id and privado) then
    raise exception 'Tarefa não pode ser ligada a um compromisso particular.' using errcode = '23514';
  end if;
  if new.status = 'concluida' then
    if tg_op = 'INSERT' or old.status is distinct from 'concluida' then
      new.concluida_em := now();
      new.concluida_por := auth.uid();
    end if;
  else
    new.concluida_em := null;
    new.concluida_por := null;
  end if;
  if new.recorrencia <> 'nenhuma' and new.serie_id is null then
    new.serie_id := new.id;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_tarefa() from public, anon;
create trigger tarefas_ajustar before insert or update on public.tarefas
  for each row execute function seguranca.ajustar_tarefa();

-- Concluir uma tarefa recorrente cria a próxima (até a data final, se houver).
create or replace function seguranca.proxima_tarefa_recorrente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_proximo date;
begin
  if new.status <> 'concluida' or new.recorrencia = 'nenhuma' or new.prazo is null
     or (tg_op = 'UPDATE' and old.status = 'concluida') then
    return null;
  end if;
  v_proximo := (new.prazo + case new.recorrencia when 'diaria' then interval '1 day' when 'semanal' then interval '7 days'
                                                 when 'mensal' then interval '1 month' else interval '1 year' end)::date;
  if new.recorrencia_ate is not null and v_proximo > new.recorrencia_ate then
    return null;
  end if;
  insert into public.tarefas (titulo, descricao, responsavel_id, prazo, hora, prioridade, cliente_id, apolice_id,
                              oportunidade_id, operacao_id, recorrencia, recorrencia_ate, serie_id, criado_por)
  values (new.titulo, new.descricao, new.responsavel_id, v_proximo, new.hora, new.prioridade, new.cliente_id, new.apolice_id,
          new.oportunidade_id, new.operacao_id, new.recorrencia, new.recorrencia_ate, new.serie_id, new.criado_por)
  on conflict (serie_id, prazo) where serie_id is not null do nothing;
  return null;
end;
$$;
revoke all on function seguranca.proxima_tarefa_recorrente() from public, anon;
create trigger tarefas_recorrencia after insert or update on public.tarefas
  for each row execute function seguranca.proxima_tarefa_recorrente();

-- Tarefa atribuída a outra pessoa: aviso para o responsável.
create or replace function seguranca.avisar_responsavel_tarefa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_autor text;
begin
  if new.responsavel_id = auth.uid() or auth.uid() is null or new.status in ('concluida', 'cancelada') then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.responsavel_id = new.responsavel_id then
    return null;
  end if;
  select split_part(nome, ' ', 1) into v_autor from public.perfis where id = auth.uid();
  perform seguranca.notificar(new.responsavel_id, 'tarefa', 'Nova tarefa para você',
    format('%s (de %s%s).', new.titulo, coalesce(v_autor, 'alguém'),
           case when new.prazo is null then '' else ', prazo ' || to_char(new.prazo, 'DD/MM/YYYY') end),
    '/tarefas?tarefa=' || new.id, format('tarefa:atribuida:%s:%s', new.id, new.responsavel_id), null, now());
  return null;
end;
$$;
revoke all on function seguranca.avisar_responsavel_tarefa() from public, anon;
create trigger tarefas_avisar after insert or update on public.tarefas
  for each row execute function seguranca.avisar_responsavel_tarefa();

alter table public.tarefas enable row level security;
create policy "tarefas: usuários ativos leem" on public.tarefas
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "tarefas: usuários ativos criam" on public.tarefas
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "tarefas: usuários ativos alteram" on public.tarefas
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "tarefas: quem criou ou admin exclui" on public.tarefas
  for delete to authenticated using (criado_por = (select auth.uid()) or (select seguranca.eh_admin()));

do $$
declare
  t text;
begin
  foreach t in array array['compromissos', 'tarefas'] loop
    execute format('create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
    execute format('create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;

-- =====================================================================================
-- Rotinas: resumo diário das tarefas (06:10) e lembretes da agenda (a cada 5 minutos)
-- =====================================================================================
create or replace function public.rotina_tarefas(p_hoje date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v_push timestamptz := ((v_hoje + time '06:10') at time zone 'America/Sao_Paulo');
  v_exec bigint;
  v_avisos int := 0;
  r record;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina, detalhes) values ('tarefas', jsonb_build_object('dia', v_hoje))
  returning id into v_exec;

  for r in
    select responsavel_id,
           count(*) filter (where prazo = v_hoje) as hoje,
           count(*) filter (where prazo < v_hoje) as atrasadas
      from public.tarefas
     where status in ('aberta', 'em_andamento') and prazo <= v_hoje
     group by responsavel_id
  loop
    if seguranca.notificar(r.responsavel_id, 'tarefa',
         case when r.hoje > 0 then format('%s tarefa(s) para hoje', r.hoje) else format('%s tarefa(s) atrasada(s)', r.atrasadas) end,
         concat_ws(' · ', case when r.hoje > 0 then format('%s para hoje', r.hoje) end,
                          case when r.atrasadas > 0 then format('%s atrasada(s)', r.atrasadas) end),
         '/tarefas', format('tarefas:dia:%s', v_hoje), 'tarefa:dia', v_push) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;

  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso', detalhes = detalhes || jsonb_build_object('avisos', v_avisos)
   where id = v_exec;
  return jsonb_build_object('dia', v_hoje, 'avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_tarefas(date) from public, anon;
grant execute on function public.rotina_tarefas(date) to authenticated;

-- Lembrete do compromisso para o dono e os participantes. Privado: o aviso não traz o título.
create or replace function public.rotina_lembretes_agenda()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  u uuid;
  v_avisos int := 0;
  v_hora text;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  for c in
    select * from public.compromissos
     where not lembrete_enviado and not cancelado and lembrete_em <= now() and inicio > now() - interval '1 hour'
     for update skip locked
  loop
    v_hora := case when c.dia_inteiro then to_char(c.inicio at time zone 'America/Sao_Paulo', 'DD/MM')
                   else to_char(c.inicio at time zone 'America/Sao_Paulo', 'HH24:MI') end;
    for u in
      select c.dono_id
      union
      select usuario_id from public.compromisso_participantes where compromisso_id = c.id and not c.privado
    loop
      if seguranca.notificar(u, 'tarefa',
           case when c.privado then format('Compromisso particular às %s', v_hora) else format('Compromisso às %s', v_hora) end,
           case when c.privado then 'Compromisso particular.' else left(c.titulo, 200) end,
           '/agenda/' || c.id, format('lembrete:%s:%s', c.id, c.lembrete_em), null, now()) is not null then
        v_avisos := v_avisos + 1;
      end if;
    end loop;
    update public.compromissos set lembrete_enviado = true where id = c.id;
  end loop;
  if v_avisos > 0 then
    perform public.disparar_envio_push();
  end if;
  return jsonb_build_object('avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_lembretes_agenda() from public, anon;
grant execute on function public.rotina_lembretes_agenda() to authenticated;

-- Histórico do cliente passa a mostrar tarefas e compromissos (privados não têm cliente nem conteúdo).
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
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos', 'apolices', 'oportunidades',
                       'operacoes_financeiras', 'tarefas', 'compromissos')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela in ('renovacoes', 'parcelas', 'comissoes') and a.usuario_id is not null
          and seguranca.cliente_da_apolice((coalesce(a.dados_depois, a.dados_antes) ->> 'apolice_id')::uuid) = p_cliente_id)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

select cron.schedule('bussola-tarefas-diaria', '10 9 * * *', $$select public.rotina_tarefas()$$);
select cron.schedule('bussola-lembretes-agenda', '*/5 * * * *', $$select public.rotina_lembretes_agenda()$$);
