-- =====================================================================================
-- Módulo 27 — E-mails automáticos (D151)
-- Enviados pelo Gmail bussoladeseguros@gmail.com (SMTP com senha de app, variáveis GMAIL_USUARIO e
-- GMAIL_SENHA_APP na Vercel). O banco só agenda e registra; o e-mail é montado e enviado pela
-- aplicação. Na homologação tudo vai só para bussoladeseguros@gmail.com.
--   * lembrete da agenda: dono e participantes (completo) + cópia na central (particular: só a hora);
--   * resumo diário às 07:00 para cada corretor + resumo da equipe na central;
--   * último dia do mês às 08:00: planilha das renovações dos próximos 3 meses para os 4 endereços.
-- =====================================================================================

-- Fila/registro de envios: guarda só o tipo, a chave e o compromisso (nunca o conteúdo).
create table public.emails_saida (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('lembrete', 'resumo_diario', 'renovacoes_mensal')),
  chave text not null unique check (length(chave) <= 200),
  compromisso_id uuid references public.compromissos (id) on delete cascade,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz,
  tentativas int not null default 0,
  ultima_tentativa_em timestamptz,
  destinatarios int,
  erro text check (length(erro) <= 500)
);
comment on table public.emails_saida is 'Registro dos e-mails automáticos (Módulo 27). Sem conteúdo, só o que foi enviado e quando.';
create index emails_saida_pendentes_idx on public.emails_saida (criado_em) where enviado_em is null;

alter table public.emails_saida enable row level security;
create policy "emails_saida: admin lê" on public.emails_saida
  for select to authenticated using ((select seguranca.eh_admin()));
-- Gravação só pela chave secreta (rotinas).

-- Chama uma rota da aplicação com o segredo das rotinas.
create or replace function seguranca.chamar_app(p_caminho text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := seguranca.segredo('url_app');
begin
  if v_url is null then
    return false;
  end if;
  perform net.http_post(
    url := v_url || p_caminho,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rotina-segredo', seguranca.segredo('rotina_segredo')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
  return true;
end;
$$;
revoke all on function seguranca.chamar_app(text) from public, anon, authenticated;

-- Rotinas agendadas (o administrador também pode rodar à mão, para testar).
create or replace function public.rotina_emails(p_tipo text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  return case p_tipo
    when 'resumo_diario' then seguranca.chamar_app('/api/rotinas/resumo-diario')
    when 'renovacoes_mensal' then seguranca.chamar_app('/api/rotinas/renovacoes-mensal')
    when 'lembretes' then seguranca.chamar_app('/api/rotinas/emails')
    else false end;
end;
$$;
revoke all on function public.rotina_emails(text) from public, anon;
grant execute on function public.rotina_emails(text) to authenticated;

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
      select usuario_id from public.compromisso_participantes where compromisso_id = c.id and not c.privado
    loop
      if seguranca.notificar(u, 'tarefa',
           case when c.privado then format('Compromisso particular às %s', v_hora) else format('Compromisso às %s', v_hora) end,
           case when c.privado then 'Compromisso particular.' else left(c.titulo, 200) end,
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

-- 07:00 em São Paulo = 10:00 UTC. Renovações: dias 28 a 31 às 08:00; a rota só envia no último dia.
select cron.schedule('bussola-resumo-diario', '0 10 * * *', $$select public.rotina_emails('resumo_diario')$$);
select cron.schedule('bussola-renovacoes-mensal', '0 11 28-31 * *', $$select public.rotina_emails('renovacoes_mensal')$$);

-- ---------------------------------------------------------------- Dados para os e-mails
-- Só a chave secreta (rotinas): montam o conteúdo na hora do envio, sem copiar nada para a fila.

-- Apólices que vencem num período (resumo diário e planilha de renovações).
create or replace function public.emails_apolices_vencendo(p_inicio date, p_fim date)
returns table (
  id uuid, cliente text, ramo text, seguradora text, numero text, inicio_vigencia date, fim_vigencia date,
  premio_total numeric, corretores text, etapa_renovacao text, telefone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, c.nome, r.nome, s.nome, a.numero_apolice, a.inicio_vigencia, a.fim_vigencia, a.premio_total,
         (select string_agg(co.nome, ', ' order by co.nome)
            from public.cliente_corretores cc join public.corretores co on co.id = cc.corretor_id
           where cc.cliente_id = c.id),
         (select rn.etapa from public.renovacoes rn where rn.apolice_id = a.id),
         (select k.telefones[1] from public.contatos_cliente k where k.cliente_id = c.id order by k.principal desc, k.criado_em limit 1)
    from public.apolices a
    join public.clientes c on c.id = a.cliente_id
    join public.ramos r on r.id = a.ramo_id
    join public.seguradoras s on s.id = a.seguradora_id
   where a.cancelada_em is null and a.fim_vigencia between p_inicio and p_fim
   order by a.fim_vigencia, c.nome
$$;
revoke all on function public.emails_apolices_vencendo(date, date) from public, anon, authenticated;
grant execute on function public.emails_apolices_vencendo(date, date) to service_role;

-- Compromissos de uma pessoa num dia (dono ou participante), no fuso de São Paulo.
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
          or (not c.privado and exists (select 1 from public.compromisso_participantes x
                                         where x.compromisso_id = c.id and x.usuario_id = p_usuario)))
   order by c.dia_inteiro desc, c.inicio
$$;
revoke all on function public.emails_agenda_dia(uuid, date) from public, anon, authenticated;
grant execute on function public.emails_agenda_dia(uuid, date) to service_role;

-- Um compromisso com quem recebe o lembrete (dono e participantes; particular: só o dono).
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
                                where x.compromisso_id = c.id and not c.privado and p.ativo and p.id <> c.dono_id), '[]'::jsonb))
    from public.compromissos c join public.perfis d on d.id = c.dono_id
   where c.id = p_id
$$;
revoke all on function public.emails_compromisso(uuid) from public, anon, authenticated;
grant execute on function public.emails_compromisso(uuid) to service_role;
