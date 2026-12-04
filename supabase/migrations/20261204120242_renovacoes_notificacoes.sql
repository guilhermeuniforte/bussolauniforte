-- Módulo 7 — Renovações e alertas.
--
-- ramos.dias_renovacao        : com quantos dias de antecedência a renovação começa (padrão 45; transporte e Frota 60)
-- renovacoes                  : uma por apólice que vai vencer, com etapa (funil) e motivo de perda
-- renovacao_responsaveis      : um ou mais corretores responsáveis pela renovação
-- notificacoes                : central de avisos de cada usuário (sino); campo `canais` já prevê o e-mail (M13)
-- preferencias_notificacao    : liga/desliga geral, por tipo e horário de silêncio
-- push_inscricoes             : aparelhos que aceitaram notificações (Web Push); um usuário pode ter vários
-- rotinas_execucoes           : registro de cada execução das rotinas agendadas
--
-- Rotinas (pg_cron, sem depender da Vercel):
--   07:00 de Brasília  public.rotina_renovacoes()      cria renovações e avisos (idempotente)
--   a cada 15 minutos  public.disparar_envio_push()    chama a função de borda "enviar-push"
-- As chaves do Web Push (VAPID) e o segredo da rotina ficam no cofre do Supabase (Vault),
-- criados automaticamente; ninguém precisa digitar chave nenhuma.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- =====================================================================================
-- Prazo de renovação por ramo
-- =====================================================================================
alter table public.ramos
  add column dias_renovacao int not null default 45 check (dias_renovacao between 1 and 180);
update public.ramos set dias_renovacao = 60 where grupo = 'transportes' or lower(nome) = 'frota';
comment on column public.ramos.dias_renovacao is 'Dias antes do fim da vigência em que a renovação começa.';

-- =====================================================================================
-- Renovações
-- =====================================================================================
create table public.renovacoes (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null unique references public.apolices (id) on delete cascade,
  data_vencimento date not null,
  etapa text not null default 'a_iniciar'
    check (etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada', 'renovada', 'perdida', 'nao_renovar')),
  motivo_perda text check (motivo_perda in ('preco', 'concorrencia', 'cliente_desistiu', 'vendeu_bem', 'outro')),
  nova_apolice_id uuid references public.apolices (id) on delete set null,
  observacoes text check (length(observacoes) <= 3000),
  criada_pela_rotina boolean not null default false,
  concluida_em timestamptz,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (etapa = 'perdida' or motivo_perda is null)
);
create index renovacoes_vencimento_idx on public.renovacoes (data_vencimento);
create index renovacoes_etapa_idx on public.renovacoes (etapa);
create index renovacoes_nova_idx on public.renovacoes (nova_apolice_id) where nova_apolice_id is not null;
comment on table public.renovacoes is 'Renovações (uma por apólice). Etapas: a_iniciar → em_cotacao → proposta_enviada → renovada | perdida | nao_renovar.';

create table public.renovacao_responsaveis (
  renovacao_id uuid not null references public.renovacoes (id) on delete cascade,
  corretor_id uuid not null references public.perfis (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (renovacao_id, corretor_id)
);
create index renovacao_responsaveis_corretor_idx on public.renovacao_responsaveis (corretor_id);

create or replace function seguranca.cliente_da_renovacao(p_renovacao_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.cliente_id from public.renovacoes r join public.apolices a on a.id = r.apolice_id where r.id = p_renovacao_id;
$$;
revoke all on function seguranca.cliente_da_renovacao(uuid) from public, anon;
grant execute on function seguranca.cliente_da_renovacao(uuid) to authenticated;

alter table public.renovacoes enable row level security;
create policy "renovacoes: quem vê o cliente lê" on public.renovacoes
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "renovacoes: quem edita o cliente insere" on public.renovacoes
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "renovacoes: quem edita o cliente altera" on public.renovacoes
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "renovacoes: admin exclui" on public.renovacoes
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.renovacao_responsaveis enable row level security;
create policy "renovacao_responsaveis: quem vê o cliente lê" on public.renovacao_responsaveis
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_da_renovacao(renovacao_id))));
create policy "renovacao_responsaveis: quem edita o cliente insere" on public.renovacao_responsaveis
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_renovacao(renovacao_id))));
create policy "renovacao_responsaveis: quem edita o cliente exclui" on public.renovacao_responsaveis
  for delete to authenticated using ((select seguranca.pode_editar_cliente(seguranca.cliente_da_renovacao(renovacao_id))));

create trigger renovacoes_auditoria after insert or update or delete on public.renovacoes
  for each row execute function seguranca.registrar_auditoria();
create trigger renovacao_responsaveis_auditoria after insert or update or delete on public.renovacao_responsaveis
  for each row execute function seguranca.registrar_auditoria();
create trigger renovacoes_atualizado_em before update on public.renovacoes
  for each row execute function seguranca.tocar_atualizado_em();

-- Etapa final grava quando terminou; voltar para uma etapa aberta limpa motivo e data.
create or replace function seguranca.ajustar_renovacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.etapa in ('renovada', 'perdida', 'nao_renovar') then
    if tg_op = 'INSERT' or old.etapa is distinct from new.etapa then
      new.concluida_em := now();
    end if;
  else
    new.concluida_em := null;
    new.motivo_perda := null;
  end if;
  if new.etapa = 'perdida' and new.motivo_perda is null then
    raise exception 'Informe o motivo da perda.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_renovacao() from public, anon;
create trigger renovacoes_ajustar before insert or update on public.renovacoes
  for each row execute function seguranca.ajustar_renovacao();

-- Cria a renovação de uma apólice com os responsáveis padrão (todos os corretores ativos da
-- divisão de comissão; se não houver, o responsável pelo cliente). Devolve o id (existente ou novo).
create or replace function seguranca.criar_renovacao_interna(p_apolice_id uuid, p_pela_rotina boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.renovacoes where apolice_id = p_apolice_id;
  if v_id is not null then
    return v_id;
  end if;

  insert into public.renovacoes (apolice_id, data_vencimento, criada_pela_rotina, criado_por)
  select a.id, a.fim_vigencia, p_pela_rotina, case when p_pela_rotina then null else auth.uid() end
    from public.apolices a where a.id = p_apolice_id
  on conflict (apolice_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.renovacoes where apolice_id = p_apolice_id;
    return v_id;
  end if;

  insert into public.renovacao_responsaveis (renovacao_id, corretor_id)
  select v_id, ac.corretor_id
    from public.apolice_corretores ac join public.perfis p on p.id = ac.corretor_id and p.ativo
   where ac.apolice_id = p_apolice_id
  on conflict do nothing;

  if not found then
    insert into public.renovacao_responsaveis (renovacao_id, corretor_id)
    select v_id, c.corretor_responsavel_id
      from public.apolices a
      join public.clientes c on c.id = a.cliente_id
      join public.perfis p on p.id = c.corretor_responsavel_id and p.ativo
     where a.id = p_apolice_id
    on conflict do nothing;
  end if;
  return v_id;
end;
$$;
revoke all on function seguranca.criar_renovacao_interna(uuid, boolean) from public, anon, authenticated;

-- Botão "Acompanhar renovação" na apólice (antes de a rotina criar sozinha).
create or replace function public.criar_renovacao(p_apolice_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(p_apolice_id)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return seguranca.criar_renovacao_interna(p_apolice_id, false);
end;
$$;
revoke all on function public.criar_renovacao(uuid) from public, anon;
grant execute on function public.criar_renovacao(uuid) to authenticated;

-- Nova apólice com apolice_anterior_id: a renovação da anterior passa a "renovada" e fica ligada.
-- Vencimento acompanha o fim da vigência da apólice.
create or replace function seguranca.sincronizar_renovacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_renovacao uuid;
begin
  if new.apolice_anterior_id is not null and new.cancelada_em is null
     and (tg_op = 'INSERT' or old.apolice_anterior_id is distinct from new.apolice_anterior_id
          or old.cancelada_em is not null) then
    v_renovacao := seguranca.criar_renovacao_interna(new.apolice_anterior_id, false);
    update public.renovacoes set etapa = 'renovada', motivo_perda = null, nova_apolice_id = new.id
     where id = v_renovacao;
  end if;
  if tg_op = 'UPDATE' and old.fim_vigencia is distinct from new.fim_vigencia then
    update public.renovacoes set data_vencimento = new.fim_vigencia where apolice_id = new.id;
  end if;
  return null;
end;
$$;
revoke all on function seguranca.sincronizar_renovacao() from public, anon;
create trigger apolices_sincronizar_renovacao after insert or update on public.apolices
  for each row execute function seguranca.sincronizar_renovacao();

-- =====================================================================================
-- Notificações
-- =====================================================================================
create table public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  tipo text not null check (tipo in ('renovacao', 'parcela', 'tarefa', 'cotacao', 'sinistro', 'sistema', 'teste')),
  -- titulo: aparece na tela bloqueada → só o mínimo, sem CPF nem valores.
  titulo text not null check (length(titulo) between 1 and 120),
  -- mensagem: detalhe visto só dentro do sistema.
  mensagem text check (length(mensagem) <= 500),
  link text check (link is null or link like '/%'),
  lida boolean not null default false,
  lida_em timestamptz,
  canais text[] not null default '{app,push}' check (canais <@ array['app', 'push', 'email']),
  -- chave: evita duplicar o mesmo aviso (ex.: renovacao:<id>:30). grupo: junta avisos parecidos no push.
  chave text,
  grupo text,
  enviar_push_apos timestamptz not null default now(),
  push_status text check (push_status in ('pendente', 'enviada', 'ignorada', 'sem_aparelho')),
  push_enviada_em timestamptz,
  criado_em timestamptz not null default now()
);
create unique index notificacoes_chave_unica on public.notificacoes (usuario_id, chave) where chave is not null;
create index notificacoes_usuario_idx on public.notificacoes (usuario_id, criado_em desc);
create index notificacoes_push_pendente_idx on public.notificacoes (enviar_push_apos) where push_status = 'pendente';

alter table public.notificacoes enable row level security;
create policy "notificacoes: dono lê" on public.notificacoes
  for select to authenticated using (usuario_id = (select auth.uid()) and (select seguranca.usuario_ativo()));
create policy "notificacoes: dono marca como lida" on public.notificacoes
  for update to authenticated
  using (usuario_id = (select auth.uid()) and (select seguranca.usuario_ativo()))
  with check (usuario_id = (select auth.uid()));
-- Ninguém insere pela API: avisos nascem das rotinas (funções internas).
-- O usuário só pode mudar "lida".
create or replace function seguranca.proteger_notificacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if (new.usuario_id, new.tipo, new.titulo, new.mensagem, new.link, new.canais, new.chave, new.grupo,
        new.enviar_push_apos, new.push_status, new.push_enviada_em, new.criado_em)
       is distinct from
       (old.usuario_id, old.tipo, old.titulo, old.mensagem, old.link, old.canais, old.chave, old.grupo,
        old.enviar_push_apos, old.push_status, old.push_enviada_em, old.criado_em) then
      raise exception 'Só é possível marcar como lida.' using errcode = '42501';
    end if;
  end if;
  new.lida_em := case when new.lida then coalesce(old.lida_em, now()) end;
  return new;
end;
$$;
revoke all on function seguranca.proteger_notificacao() from public, anon;
create trigger notificacoes_proteger before update on public.notificacoes
  for each row execute function seguranca.proteger_notificacao();

-- Cria um aviso respeitando a preferência "não receber este tipo" para o push.
create or replace function seguranca.notificar(
  p_usuario uuid, p_tipo text, p_titulo text, p_mensagem text, p_link text,
  p_chave text default null, p_grupo text default null, p_enviar_push_apos timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link, chave, grupo, enviar_push_apos, push_status)
  select p_usuario, p_tipo, p_titulo, p_mensagem, p_link, p_chave, p_grupo, p_enviar_push_apos, 'pendente'
    from public.perfis where id = p_usuario and ativo
  on conflict (usuario_id, chave) where chave is not null do nothing
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function seguranca.notificar(uuid, text, text, text, text, text, text, timestamptz) from public, anon, authenticated;

create or replace function public.marcar_notificacoes_lidas(p_ids uuid[] default null)
returns int
language sql
set search_path = ''
as $$
  with m as (
    update public.notificacoes set lida = true
     where usuario_id = auth.uid() and not lida and (p_ids is null or id = any (p_ids))
    returning 1
  )
  select count(*)::int from m;
$$;
revoke all on function public.marcar_notificacoes_lidas(uuid[]) from public, anon;
grant execute on function public.marcar_notificacoes_lidas(uuid[]) to authenticated;

-- =====================================================================================
-- Preferências e aparelhos
-- =====================================================================================
create table public.preferencias_notificacao (
  usuario_id uuid primary key references public.perfis (id) on delete cascade,
  push_ativo boolean not null default true,
  tipos_desligados text[] not null default '{}'
    check (tipos_desligados <@ array['renovacao', 'parcela', 'tarefa', 'cotacao', 'sinistro']),
  silencio_inicio time,
  silencio_fim time,
  atualizado_em timestamptz not null default now(),
  check ((silencio_inicio is null) = (silencio_fim is null))
);
alter table public.preferencias_notificacao enable row level security;
create policy "preferencias_notificacao: dono lê" on public.preferencias_notificacao
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "preferencias_notificacao: dono insere" on public.preferencias_notificacao
  for insert to authenticated with check (usuario_id = (select auth.uid()) and (select seguranca.usuario_ativo()));
create policy "preferencias_notificacao: dono altera" on public.preferencias_notificacao
  for update to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));
create trigger preferencias_notificacao_atualizado_em before update on public.preferencias_notificacao
  for each row execute function seguranca.tocar_atualizado_em();

create table public.push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  aparelho text check (length(aparelho) <= 200),
  criado_em timestamptz not null default now(),
  ultimo_envio_em timestamptz
);
create index push_inscricoes_usuario_idx on public.push_inscricoes (usuario_id);
alter table public.push_inscricoes enable row level security;
create policy "push_inscricoes: dono lê" on public.push_inscricoes
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "push_inscricoes: dono remove" on public.push_inscricoes
  for delete to authenticated using (usuario_id = (select auth.uid()));

-- Registra o aparelho (se o mesmo navegador era de outro usuário, passa para quem entrou agora).
create or replace function public.registrar_push(p_endpoint text, p_p256dh text, p_auth text, p_aparelho text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  insert into public.push_inscricoes (usuario_id, endpoint, p256dh, auth, aparelho)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_aparelho, 200))
  on conflict (endpoint) do update
    set usuario_id = excluded.usuario_id, p256dh = excluded.p256dh, auth = excluded.auth,
        aparelho = excluded.aparelho;
end;
$$;
revoke all on function public.registrar_push(text, text, text, text) from public, anon;
grant execute on function public.registrar_push(text, text, text, text) to authenticated;

-- =====================================================================================
-- Registro das rotinas
-- =====================================================================================
create table public.rotinas_execucoes (
  id bigint generated always as identity primary key,
  rotina text not null,
  iniciado_em timestamptz not null default now(),
  concluido_em timestamptz,
  status text not null default 'executando' check (status in ('executando', 'sucesso', 'falha')),
  detalhes jsonb not null default '{}'::jsonb
);
create index rotinas_execucoes_rotina_idx on public.rotinas_execucoes (rotina, iniciado_em desc);
alter table public.rotinas_execucoes enable row level security;
create policy "rotinas_execucoes: admin lê" on public.rotinas_execucoes
  for select to authenticated using ((select seguranca.eh_admin()));

-- =====================================================================================
-- Rotina diária de renovações (idempotente)
-- =====================================================================================
create or replace function public.rotina_renovacoes(p_hoje date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  -- Avisos de renovação saem no push às 8h (resumo matinal); dentro do sistema aparecem na hora.
  v_push timestamptz := ((v_hoje + time '08:00') at time zone 'America/Sao_Paulo');
  v_exec bigint;
  v_criadas int := 0;
  v_avisos int := 0;
  v_limpas int := 0;
  r record;
  v_dias int;
  v_marco int;
  v_titulo text;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina, detalhes) values ('renovacoes', jsonb_build_object('dia', v_hoje))
  returning id into v_exec;

  -- 1) Renovações que entraram no prazo do ramo (apólices emitidas, não canceladas, ainda não renovadas).
  for r in
    select a.id
      from public.apolices a
      join public.ramos ra on ra.id = a.ramo_id
     where a.cancelada_em is null
       and (a.numero_apolice is not null or a.emitida_em is not null)
       and a.fim_vigencia - v_hoje <= ra.dias_renovacao
       and a.fim_vigencia >= v_hoje - 30
       and not exists (select 1 from public.renovacoes x where x.apolice_id = a.id)
       and not exists (select 1 from public.apolices n where n.apolice_anterior_id = a.id and n.cancelada_em is null)
  loop
    perform seguranca.criar_renovacao_interna(r.id, true);
    v_criadas := v_criadas + 1;
  end loop;

  -- 2) Avisos nos marcos 60, 45, 30, 15, 7, 1 e 0 dia(s) para cada responsável (um por marco).
  for r in
    select rn.id, rn.data_vencimento, rr.corretor_id, c.nome as cliente
      from public.renovacoes rn
      join public.renovacao_responsaveis rr on rr.renovacao_id = rn.id
      join public.perfis p on p.id = rr.corretor_id and p.ativo
      join public.apolices a on a.id = rn.apolice_id
      join public.clientes c on c.id = a.cliente_id
     where rn.etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada')
       and rn.data_vencimento between v_hoje and v_hoje + 60
  loop
    v_dias := r.data_vencimento - v_hoje;
    v_marco := (select min(m) from unnest(array[0, 1, 7, 15, 30, 45, 60]) m where m >= v_dias);
    v_titulo := case
      when v_dias = 0 then 'Renovação vence hoje'
      when v_dias = 1 then 'Renovação vence amanhã'
      else format('Renovação vence em %s dias', v_dias)
    end;
    if seguranca.notificar(
         r.corretor_id, 'renovacao', v_titulo,
         format('%s — vencimento em %s.', r.cliente, to_char(r.data_vencimento, 'DD/MM/YYYY')),
         '/renovacoes/' || r.id, format('renovacao:%s:%s', r.id, v_marco),
         format('renovacao:%s', v_dias), v_push) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;

  -- 3) Retenção: avisos lidos há mais de 90 dias e não lidos há mais de 180; registro das rotinas após 1 ano.
  with x as (
    delete from public.notificacoes
     where (lida and lida_em < now() - interval '90 days') or criado_em < now() - interval '180 days'
    returning 1
  )
  select count(*) into v_limpas from x;
  delete from public.rotinas_execucoes where iniciado_em < now() - interval '1 year';

  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso',
         detalhes = detalhes || jsonb_build_object('renovacoes_criadas', v_criadas, 'avisos', v_avisos, 'avisos_removidos', v_limpas)
   where id = v_exec;
  return jsonb_build_object('dia', v_hoje, 'renovacoes_criadas', v_criadas, 'avisos', v_avisos, 'avisos_removidos', v_limpas);
end;
$$;
revoke all on function public.rotina_renovacoes(date) from public, anon;
grant execute on function public.rotina_renovacoes(date) to authenticated;

-- =====================================================================================
-- Web Push: chaves, segredo e envio
-- =====================================================================================
-- Segredo que a rotina manda para a função de borda (gerado aqui, guardado no Vault).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'rotina_segredo') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'rotina_segredo',
                                'Segredo da rotina de envio de notificações (pg_cron → função enviar-push).');
  end if;
end $$;

create or replace function seguranca.segredo(p_nome text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_nome limit 1;
$$;
revoke all on function seguranca.segredo(text) from public, anon, authenticated;

-- Chave pública do push (o navegador precisa dela para se inscrever). Não é segredo.
create or replace function public.chave_publica_push()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select seguranca.segredo('vapid_publica');
$$;
revoke all on function public.chave_publica_push() from public, anon;
grant execute on function public.chave_publica_push() to authenticated;

-- Para a função de borda (chave secreta do servidor): segredos e gravação das chaves VAPID.
create or replace function public.push_configuracao()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'segredo', seguranca.segredo('rotina_segredo'),
    'vapid_publica', seguranca.segredo('vapid_publica'),
    'vapid_privada', seguranca.segredo('vapid_privada'));
$$;
revoke all on function public.push_configuracao() from public, anon, authenticated;
grant execute on function public.push_configuracao() to service_role;

create or replace function public.push_salvar_chaves(p_publica text, p_privada text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Só grava se ainda não existir (nunca troca as chaves: trocar invalidaria os aparelhos inscritos).
  if seguranca.segredo('vapid_publica') is null then
    perform vault.create_secret(p_publica, 'vapid_publica', 'Chave pública VAPID (Web Push).');
    perform vault.create_secret(p_privada, 'vapid_privada', 'Chave privada VAPID (Web Push).');
  end if;
end;
$$;
revoke all on function public.push_salvar_chaves(text, text) from public, anon, authenticated;
grant execute on function public.push_salvar_chaves(text, text) to service_role;

-- Monta as mensagens a enviar agora: respeita usuário ativo, preferências, horário de silêncio
-- e junta avisos parecidos ("2 renovações vencem hoje"). Mais de 3 grupos → um resumo.
-- Marca como 'ignorada' o que não deve sair e como 'sem_aparelho' quem não tem aparelho inscrito.
create or replace function public.push_preparar()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agora time := (now() at time zone 'America/Sao_Paulo')::time;
  v_saida jsonb := '[]'::jsonb;
  u record;
  g record;
  v_grupos jsonb;
  v_ids uuid[];
  v_qtd int;
begin
  -- Avisos velhos (mais de 24 h esperando) não saem mais no push.
  update public.notificacoes set push_status = 'ignorada'
   where push_status = 'pendente' and enviar_push_apos < now() - interval '24 hours';

  -- Usuário desativado, push desligado ou tipo desligado.
  update public.notificacoes n set push_status = 'ignorada'
    from public.perfis p
    left join public.preferencias_notificacao pr on pr.usuario_id = p.id
   where n.push_status = 'pendente' and p.id = n.usuario_id
     and (not p.ativo or coalesce(not pr.push_ativo, false) or n.tipo = any (coalesce(pr.tipos_desligados, '{}')));

  -- Sem aparelho inscrito.
  update public.notificacoes n set push_status = 'sem_aparelho'
   where n.push_status = 'pendente'
     and not exists (select 1 from public.push_inscricoes i where i.usuario_id = n.usuario_id);

  for u in
    select n.usuario_id
      from public.notificacoes n
      left join public.preferencias_notificacao pr on pr.usuario_id = n.usuario_id
     where n.push_status = 'pendente' and n.enviar_push_apos <= now()
       and not (pr.silencio_inicio is not null and (
             (pr.silencio_inicio <= pr.silencio_fim and v_agora >= pr.silencio_inicio and v_agora < pr.silencio_fim)
          or (pr.silencio_inicio > pr.silencio_fim and (v_agora >= pr.silencio_inicio or v_agora < pr.silencio_fim))))
     group by n.usuario_id
  loop
    v_grupos := '[]'::jsonb;
    for g in
      select coalesce(n.grupo, n.id::text) as grupo, n.tipo, array_agg(n.id order by n.criado_em) as ids,
             count(*)::int as qtd, min(n.titulo) as titulo, min(n.link) as link
        from public.notificacoes n
       where n.usuario_id = u.usuario_id and n.push_status = 'pendente' and n.enviar_push_apos <= now()
       group by coalesce(n.grupo, n.id::text), n.tipo
       order by min(n.criado_em)
    loop
      v_grupos := v_grupos || jsonb_build_array(jsonb_build_object(
        'ids', to_jsonb(g.ids),
        'titulo', case when g.qtd = 1 then g.titulo
                       when g.tipo = 'renovacao' then
                         regexp_replace(g.titulo, '^Renovação vence', format('%s renovações vencem', g.qtd))
                       else format('%s avisos: %s', g.qtd, g.titulo) end,
        'link', case when g.qtd = 1 then g.link when g.tipo = 'renovacao' then '/renovacoes' else '/notificacoes' end,
        'tag', g.grupo));
    end loop;

    if jsonb_array_length(v_grupos) > 3 then
      select array_agg(x.v::uuid), count(*)::int into v_ids, v_qtd
        from jsonb_array_elements(v_grupos) as e(v), jsonb_array_elements_text(e.v -> 'ids') as x(v);
      v_saida := v_saida || jsonb_build_array(jsonb_build_object(
        'usuario_id', u.usuario_id, 'ids', to_jsonb(v_ids),
        'titulo', format('Resumo: %s avisos novos', v_qtd), 'link', '/notificacoes', 'tag', 'resumo'));
    else
      select v_saida || coalesce(jsonb_agg(e.v || jsonb_build_object('usuario_id', u.usuario_id)), '[]'::jsonb)
        into v_saida from jsonb_array_elements(v_grupos) as e(v);
    end if;
  end loop;

  return jsonb_build_object(
    'mensagens', v_saida,
    'inscricoes', coalesce((
      select jsonb_agg(jsonb_build_object('usuario_id', i.usuario_id, 'endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth))
        from public.push_inscricoes i
       where i.usuario_id in (select (m ->> 'usuario_id')::uuid from jsonb_array_elements(v_saida) m)), '[]'::jsonb));
end;
$$;
revoke all on function public.push_preparar() from public, anon, authenticated;
grant execute on function public.push_preparar() to service_role;

create or replace function public.push_concluir(p_enviadas uuid[], p_sem_aparelho uuid[], p_endpoints_invalidos text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notificacoes set push_status = 'enviada', push_enviada_em = now()
   where id = any (coalesce(p_enviadas, '{}'));
  update public.notificacoes set push_status = 'sem_aparelho'
   where id = any (coalesce(p_sem_aparelho, '{}')) and push_status = 'pendente';
  delete from public.push_inscricoes where endpoint = any (coalesce(p_endpoints_invalidos, '{}'));
  update public.push_inscricoes set ultimo_envio_em = now()
   where usuario_id in (select usuario_id from public.notificacoes where id = any (coalesce(p_enviadas, '{}')));
  insert into public.rotinas_execucoes (rotina, concluido_em, status, detalhes)
  select 'envio_push', now(), 'sucesso', jsonb_build_object(
           'enviadas', coalesce(array_length(p_enviadas, 1), 0),
           'aparelhos_removidos', coalesce(array_length(p_endpoints_invalidos, 1), 0))
   where coalesce(array_length(p_enviadas, 1), 0) + coalesce(array_length(p_endpoints_invalidos, 1), 0) > 0;
end;
$$;
revoke all on function public.push_concluir(uuid[], uuid[], text[]) from public, anon, authenticated;
grant execute on function public.push_concluir(uuid[], uuid[], text[]) to service_role;

-- Chama a função de borda (pelo pg_net, sem esperar a resposta). Sem o endereço configurado
-- no Vault ('url_funcoes'), não faz nada (ambiente local).
create or replace function public.disparar_envio_push()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := seguranca.segredo('url_funcoes');
begin
  if auth.uid() is not null and not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if v_url is null then
    return false;
  end if;
  perform net.http_post(
    url := v_url || '/enviar-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rotina-segredo', seguranca.segredo('rotina_segredo')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000);
  return true;
end;
$$;
revoke all on function public.disparar_envio_push() from public, anon;
grant execute on function public.disparar_envio_push() to authenticated;

-- "Enviar notificação de teste": cria o aviso e já dispara o envio.
create or replace function public.notificacao_teste()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link, push_status)
  values (auth.uid(), 'teste', 'Notificação de teste', 'Se você viu isto no aparelho, as notificações estão funcionando.',
          '/notificacoes/preferencias', 'pendente');
  return public.disparar_envio_push();
end;
$$;
revoke all on function public.notificacao_teste() from public, anon;
grant execute on function public.notificacao_teste() to authenticated;

-- =====================================================================================
-- Consultas das telas
-- =====================================================================================
create or replace function public.buscar_renovacoes(
  p_mes date default null,          -- primeiro dia do mês do vencimento
  p_corretor uuid default null,
  p_seguradora uuid default null,
  p_ramo uuid default null,
  p_etapa text default null,
  p_termo text default null
)
returns table (
  id uuid, apolice_id uuid, cliente_id uuid, cliente_nome text, numero_apolice text, seguradora text, ramo text,
  data_vencimento date, dias int, etapa text, motivo_perda text, nova_apolice_id uuid, premio_total numeric,
  comissao_total numeric, responsaveis jsonb
)
language sql
stable
set search_path = ''
as $$
  select r.id, a.id, c.id, c.nome, coalesce(a.numero_apolice, a.numero_proposta), s.nome, ra.nome,
         r.data_vencimento, (r.data_vencimento - (now() at time zone 'America/Sao_Paulo')::date)::int,
         r.etapa, r.motivo_perda, r.nova_apolice_id, a.premio_total, a.comissao_total,
         coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome) order by p.nome)
                     from public.renovacao_responsaveis rr join public.perfis p on p.id = rr.corretor_id
                    where rr.renovacao_id = r.id), '[]'::jsonb)
    from public.renovacoes r
    join public.apolices a on a.id = r.apolice_id
    join public.clientes c on c.id = a.cliente_id
    join public.seguradoras s on s.id = a.seguradora_id
    join public.ramos ra on ra.id = a.ramo_id
   where (p_mes is null or date_trunc('month', r.data_vencimento) = date_trunc('month', p_mes))
     and (p_corretor is null or exists (select 1 from public.renovacao_responsaveis rr where rr.renovacao_id = r.id and rr.corretor_id = p_corretor))
     and (p_seguradora is null or a.seguradora_id = p_seguradora)
     and (p_ramo is null or a.ramo_id = p_ramo)
     and (p_etapa is null or r.etapa = p_etapa)
     and (nullif(trim(coalesce(p_termo, '')), '') is null
          or lower(c.nome) like '%' || lower(trim(p_termo)) || '%'
          or lower(coalesce(a.numero_apolice, '')) like '%' || lower(trim(p_termo)) || '%')
   order by r.data_vencimento, c.nome
   limit 500;
$$;
revoke all on function public.buscar_renovacoes(date, uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.buscar_renovacoes(date, uuid, uuid, uuid, text, text) to authenticated;

-- Indicadores do mês (mesmos filtros): total, renovadas, perdidas, taxa e motivos de perda.
create or replace function public.indicadores_renovacoes(
  p_mes date default null, p_corretor uuid default null, p_seguradora uuid default null, p_ramo uuid default null
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with b as (
    select * from public.buscar_renovacoes(p_mes, p_corretor, p_seguradora, p_ramo, null, null)
  )
  select jsonb_build_object(
    'total', (select count(*) from b),
    'abertas', (select count(*) from b where etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada')),
    'renovadas', (select count(*) from b where etapa = 'renovada'),
    'perdidas', (select count(*) from b where etapa = 'perdida'),
    'nao_renovar', (select count(*) from b where etapa = 'nao_renovar'),
    'taxa', (select case when count(*) filter (where etapa in ('renovada', 'perdida')) = 0 then null
                         else round(100.0 * count(*) filter (where etapa = 'renovada')
                                    / count(*) filter (where etapa in ('renovada', 'perdida')), 1) end from b),
    'premio_aberto', (select coalesce(sum(premio_total), 0) from b where etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada')),
    'motivos', coalesce((select jsonb_agg(jsonb_build_object('motivo', motivo_perda, 'qtd', qtd) order by qtd desc)
                           from (select motivo_perda, count(*) as qtd from b where etapa = 'perdida' group by motivo_perda) m), '[]'::jsonb));
$$;
revoke all on function public.indicadores_renovacoes(date, uuid, uuid, uuid) from public, anon;
grant execute on function public.indicadores_renovacoes(date, uuid, uuid, uuid) to authenticated;

-- Histórico do cliente passa a mostrar renovações.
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
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos', 'apolices')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela = 'renovacoes'
          and seguranca.cliente_da_apolice((coalesce(a.dados_depois, a.dados_antes) ->> 'apolice_id')::uuid) = p_cliente_id)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

-- =====================================================================================
-- Agendamentos (pg_cron usa UTC: 10:00 UTC = 07:00 em Brasília)
-- =====================================================================================
select cron.schedule('bussola-renovacoes-diaria', '0 10 * * *', $$select public.rotina_renovacoes()$$);
select cron.schedule('bussola-envio-push', '*/15 * * * *', $$select public.disparar_envio_push()$$);
