-- =====================================================================================
-- Módulo 29B — Tarefa com várias pessoas (D163)
-- Além do responsável, a tarefa pode ter outras pessoas. Cada uma vê a tarefa na própria agenda
-- e é avisada ao ser incluída. Todos os usuários ativos veem e editam (D04).
-- =====================================================================================

create table public.tarefa_participantes (
  tarefa_id uuid not null references public.tarefas (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (tarefa_id, usuario_id)
);
create index tarefa_participantes_usuario_idx on public.tarefa_participantes (usuario_id);
comment on table public.tarefa_participantes is 'Outras pessoas da tarefa, além do responsável.';

alter table public.tarefa_participantes enable row level security;
create policy "tarefa_participantes: usuários leem" on public.tarefa_participantes
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "tarefa_participantes: usuários incluem" on public.tarefa_participantes
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "tarefa_participantes: usuários removem" on public.tarefa_participantes
  for delete to authenticated using ((select seguranca.usuario_ativo()));

-- Aviso a quem foi incluído (não a quem se incluiu).
create or replace function seguranca.avisar_participante_tarefa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tarefas%rowtype;
  v_autor text;
begin
  select * into t from public.tarefas where id = new.tarefa_id;
  if new.usuario_id = auth.uid() or auth.uid() is null or t.status in ('concluida', 'cancelada')
     or new.usuario_id = t.responsavel_id then
    return null;
  end if;
  select split_part(nome, ' ', 1) into v_autor from public.perfis where id = auth.uid();
  perform seguranca.notificar(new.usuario_id, 'tarefa', 'Você foi incluído numa tarefa',
    format('%s (de %s%s).', t.titulo, coalesce(v_autor, 'alguém'),
           case when t.prazo is null then '' else ', prazo ' || to_char(t.prazo, 'DD/MM/YYYY') end),
    '/tarefas?tarefa=' || t.id, format('tarefa:participante:%s:%s', t.id, new.usuario_id), null, now());
  return null;
end;
$$;
revoke all on function seguranca.avisar_participante_tarefa() from public, anon;
create trigger tarefa_participantes_avisar after insert on public.tarefa_participantes
  for each row execute function seguranca.avisar_participante_tarefa();
