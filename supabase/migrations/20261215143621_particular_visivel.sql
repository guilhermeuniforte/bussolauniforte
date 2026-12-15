-- Módulo 38 — Compromisso particular visível para todos (15/12/2026, D172; substitui D05/D12 na
-- agenda). Todos os usuários ativos veem o particular inteiro, com a etiqueta "Compromisso
-- particular". Só o dono edita ou exclui. O "Ocupado" (agenda_ocupado) deixa de ser usado.
-- A auditoria continua guardando o particular sem conteúdo (menos dado guardado).

drop policy "compromissos: públicos para todos, privados só para o dono" on public.compromissos;
create policy "compromissos: usuário ativo vê todos (particular com etiqueta)" on public.compromissos
  for select to authenticated
  using ((select seguranca.usuario_ativo()));

drop policy "compromissos: usuário ativo cria (privado só para si)" on public.compromissos;
create policy "compromissos: usuário ativo cria" on public.compromissos
  for insert to authenticated
  with check ((select seguranca.usuario_ativo()));

comment on table public.compromissos is 'Agenda. privado = compromisso particular: todos veem, com a etiqueta; só o dono edita ou exclui (D172).';

create or replace function seguranca.pode_ver_compromisso(p_compromisso uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select seguranca.usuario_ativo() and exists (select 1 from public.compromissos c where c.id = p_compromisso);
$$;
revoke all on function seguranca.pode_ver_compromisso(uuid) from public, anon;
grant execute on function seguranca.pode_ver_compromisso(uuid) to authenticated;

-- Sem "Ocupado": o particular aparece inteiro para todos.
create or replace function public.agenda_ocupado(p_inicio timestamptz, p_fim timestamptz)
returns table (chave text, dono_id uuid, dono text, inicio timestamptz, fim timestamptz, dia_inteiro boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select null::text, null::uuid, null::text, null::timestamptz, null::timestamptz, null::boolean where false
$$;
revoke all on function public.agenda_ocupado(timestamptz, timestamptz) from public, anon;
grant execute on function public.agenda_ocupado(timestamptz, timestamptz) to authenticated;

-- Lembretes e e-mails: o particular vai para o dono e os participantes, com o título.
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
  v_emails int := 0;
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
      select usuario_id from public.compromisso_participantes where compromisso_id = c.id
    loop
      if seguranca.notificar(u, 'tarefa',
           case when c.privado then format('Compromisso particular às %s', v_hora) else format('Compromisso às %s', v_hora) end,
           left(c.titulo, 200),
           '/agenda/' || c.id, format('lembrete:%s:%s', c.id, c.lembrete_em), null, now()) is not null then
        v_avisos := v_avisos + 1;
      end if;
    end loop;
    -- E-mail do lembrete (Módulo 27): só o id vai para a fila, o conteúdo não é copiado.
    insert into public.emails_saida (tipo, chave, compromisso_id)
    values ('lembrete', format('lembrete:%s:%s', c.id, c.lembrete_em), c.id)
    on conflict (chave) do nothing;
    v_emails := v_emails + 1;
    update public.compromissos set lembrete_enviado = true where id = c.id;
  end loop;
  if v_avisos > 0 then
    perform public.disparar_envio_push();
  end if;
  -- E-mails novos, ou que falharam/não chegaram à aplicação (até 5 tentativas na primeira hora).
  if v_emails > 0 or exists (select 1 from public.emails_saida
                              where tipo = 'lembrete' and enviado_em is null and tentativas < 5
                                and criado_em > now() - interval '1 hour'
                                and coalesce(ultima_tentativa_em, criado_em) < now() - interval '3 minutes') then
    perform seguranca.chamar_app('/api/rotinas/emails');
  end if;
  return jsonb_build_object('avisos', v_avisos, 'emails', v_emails);
end;
$$;

revoke all on function public.rotina_lembretes_agenda() from public, anon;
grant execute on function public.rotina_lembretes_agenda() to authenticated;

create or replace function public.emails_agenda_dia(p_usuario uuid, p_dia date)
returns table (id uuid, titulo text, inicio timestamptz, fim timestamptz, dia_inteiro boolean, privado boolean, dono text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.titulo, c.inicio, c.fim, c.dia_inteiro, c.privado, p.nome
    from public.compromissos c
    join public.perfis p on p.id = c.dono_id
   where not c.cancelado
     and (c.inicio at time zone 'America/Sao_Paulo')::date <= p_dia
     and (c.fim at time zone 'America/Sao_Paulo')::date >= p_dia
     and (c.dono_id = p_usuario
          or exists (select 1 from public.compromisso_participantes x
                      where x.compromisso_id = c.id and x.usuario_id = p_usuario))
   order by c.dia_inteiro desc, c.inicio
$$;
revoke all on function public.emails_agenda_dia(uuid, date) from public, anon, authenticated;
grant execute on function public.emails_agenda_dia(uuid, date) to service_role;

create or replace function public.emails_compromisso(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'titulo', c.titulo, 'inicio', c.inicio, 'fim', c.fim, 'dia_inteiro', c.dia_inteiro,
    'privado', c.privado, 'local', c.local, 'link', c.link, 'descricao', c.descricao, 'cancelado', c.cancelado,
    'cliente', (select cl.nome from public.clientes cl where cl.id = c.cliente_id),
    'dono', d.nome, 'dono_email', d.email,
    'participantes', coalesce((select jsonb_agg(jsonb_build_object('nome', p.nome, 'email', p.email) order by p.nome)
                                 from public.compromisso_participantes x join public.perfis p on p.id = x.usuario_id
                                where x.compromisso_id = c.id and p.ativo and p.id <> c.dono_id), '[]'::jsonb))
    from public.compromissos c join public.perfis d on d.id = c.dono_id
   where c.id = p_id
$$;
revoke all on function public.emails_compromisso(uuid) from public, anon, authenticated;
grant execute on function public.emails_compromisso(uuid) to service_role;
