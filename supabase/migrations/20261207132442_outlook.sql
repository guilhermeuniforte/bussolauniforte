-- Módulo 13 — Integração com o Outlook (calendário), via Microsoft Graph com login de cada usuário.
-- O token de renovação fica no Vault (criptografado); só as rotinas do sistema (chave secreta) leem.
-- A sincronização roda no servidor do Next (rota /api/integracoes/outlook/sincronizar), chamada pelo
-- pg_cron a cada 15 minutos, depois de salvar um compromisso e pelo botão "Sincronizar agora".

create table public.integracoes_outlook (
  usuario_id uuid primary key references public.perfis (id) on delete cascade,
  email text not null check (length(email) <= 320),
  token_secret_id uuid,
  delta_link text,
  janela_inicio date,
  janela_fim date,
  conectado_em timestamptz not null default now(),
  ultima_sincronizacao timestamptz,
  ultimo_erro text check (length(ultimo_erro) <= 1000),
  ativo boolean not null default true
);
comment on table public.integracoes_outlook is 'Conta Microsoft conectada por usuário. Token no Vault (token_secret_id).';

alter table public.integracoes_outlook enable row level security;
-- Cada um vê e desconecta só a própria conta. Gravação: só rotinas do sistema (chave secreta).
create policy "integracoes_outlook: dono lê" on public.integracoes_outlook
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "integracoes_outlook: dono desconecta" on public.integracoes_outlook
  for delete to authenticated using (usuario_id = (select auth.uid()));

-- Desconectar apaga o token do Vault.
create or replace function seguranca.apagar_token_outlook()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.token_secret_id is not null then
    delete from vault.secrets where id = old.token_secret_id;
  end if;
  return old;
end;
$$;
revoke all on function seguranca.apagar_token_outlook() from public, anon, authenticated;
create trigger integracoes_outlook_apagar_token after delete on public.integracoes_outlook
  for each row execute function seguranca.apagar_token_outlook();

-- Auditoria só de conectar/desconectar (sem o conteúdo do token, que nem está na tabela).
create trigger integracoes_outlook_auditoria after insert or delete on public.integracoes_outlook
  for each row execute function seguranca.registrar_auditoria();

-- Controle da sincronização nos compromissos.
alter table public.compromissos
  add column origem text not null default 'bussola' check (origem in ('bussola', 'outlook')),
  add column outlook_sincronizado_em timestamptz,
  add column outlook_modificado_em timestamptz;
create unique index compromissos_externo_idx on public.compromissos (dono_id, id_externo) where id_externo is not null;
comment on column public.compromissos.outlook_sincronizado_em is 'Última vez que este compromisso foi enviado ao Outlook ou atualizado a partir dele.';
comment on column public.compromissos.outlook_modificado_em is 'lastModifiedDateTime do evento no Outlook na última sincronização.';

-- Compromisso excluído na Bússola: o evento sai do Outlook na próxima sincronização.
create table public.outlook_exclusoes (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  id_externo text not null,
  criado_em timestamptz not null default now()
);
alter table public.outlook_exclusoes enable row level security;
-- Sem políticas para usuários: só as rotinas do sistema (chave secreta) leem e apagam.
comment on table public.outlook_exclusoes is 'Fila de eventos a apagar no Outlook. Acesso só pelas rotinas do sistema.';

create or replace function seguranca.enfileirar_exclusao_outlook()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.id_externo is not null and exists (select 1 from public.integracoes_outlook i where i.usuario_id = old.dono_id) then
    insert into public.outlook_exclusoes (usuario_id, id_externo) values (old.dono_id, old.id_externo);
  end if;
  return old;
end;
$$;
revoke all on function seguranca.enfileirar_exclusao_outlook() from public, anon, authenticated;
create trigger compromissos_exclusao_outlook after delete on public.compromissos
  for each row execute function seguranca.enfileirar_exclusao_outlook();

-- Compromisso que muda de dono: o evento sai do Outlook do dono antigo e é criado no do novo.
create or replace function seguranca.trocar_dono_outlook()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.dono_id is distinct from new.dono_id and old.id_externo is not null then
    if exists (select 1 from public.integracoes_outlook i where i.usuario_id = old.dono_id) then
      insert into public.outlook_exclusoes (usuario_id, id_externo) values (old.dono_id, old.id_externo);
    end if;
    new.id_externo := null;
    new.outlook_sincronizado_em := null;
    new.outlook_modificado_em := null;
    new.origem := 'bussola';
  end if;
  return new;
end;
$$;
revoke all on function seguranca.trocar_dono_outlook() from public, anon, authenticated;
create trigger compromissos_trocar_dono_outlook before update of dono_id on public.compromissos
  for each row execute function seguranca.trocar_dono_outlook();

-- =====================================================================================
-- Funções só para as rotinas do sistema (service_role).
-- =====================================================================================

-- Guarda (ou troca) a conexão e o token de renovação.
create or replace function public.outlook_salvar_conexao(p_usuario uuid, p_email text, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select token_secret_id into v_id from public.integracoes_outlook where usuario_id = p_usuario;
  if v_id is null then
    v_id := vault.create_secret(p_token, 'outlook_' || p_usuario::text || '_' || extract(epoch from now())::bigint,
                                'Token de renovação do Outlook');
  else
    perform vault.update_secret(v_id, p_token);
  end if;
  insert into public.integracoes_outlook (usuario_id, email, token_secret_id)
  values (p_usuario, p_email, v_id)
  on conflict (usuario_id) do update
    set email = excluded.email, token_secret_id = excluded.token_secret_id, ativo = true,
        ultimo_erro = null, conectado_em = now();
end;
$$;

-- Troca só o token (a Microsoft devolve um novo a cada renovação).
create or replace function public.outlook_trocar_token(p_usuario uuid, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select token_secret_id into v_id from public.integracoes_outlook where usuario_id = p_usuario;
  if v_id is not null then
    perform vault.update_secret(v_id, p_token);
  end if;
end;
$$;

create or replace function public.outlook_token(p_usuario uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.decrypted_secret from public.integracoes_outlook i
    join vault.decrypted_secrets s on s.id = i.token_secret_id
   where i.usuario_id = p_usuario and i.ativo;
$$;

-- Confere o segredo enviado pelo pg_cron (o mesmo das outras rotinas, guardado no Vault).
create or replace function public.conferir_segredo_rotina(p_segredo text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_segredo is not null and p_segredo = seguranca.segredo('rotina_segredo');
$$;

revoke all on function public.outlook_salvar_conexao(uuid, text, text) from public, anon, authenticated;
revoke all on function public.outlook_trocar_token(uuid, text) from public, anon, authenticated;
revoke all on function public.outlook_token(uuid) from public, anon, authenticated;
revoke all on function public.conferir_segredo_rotina(text) from public, anon, authenticated;
grant execute on function public.outlook_salvar_conexao(uuid, text, text) to service_role;
grant execute on function public.outlook_trocar_token(uuid, text) to service_role;
grant execute on function public.outlook_token(uuid) to service_role;
grant execute on function public.conferir_segredo_rotina(text) to service_role;

-- Compromissos do usuário que mudaram na Bússola depois da última sincronização (a enviar ao Outlook).
create or replace function public.outlook_pendentes(p_usuario uuid)
returns setof public.compromissos
language sql
stable
security definer
set search_path = ''
as $$
  select c.* from public.compromissos c
   where c.dono_id = p_usuario
     and (c.outlook_sincronizado_em is null or c.atualizado_em > c.outlook_sincronizado_em)
     and c.fim >= now() - interval '30 days'
     and not (c.id_externo is null and c.cancelado)
   order by c.inicio
   limit 200;
$$;

-- Marca o compromisso como enviado (id do evento e data de modificação no Outlook).
create or replace function public.outlook_marcar(p_id uuid, p_externo text, p_modificado timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.compromissos
     set id_externo = p_externo, outlook_modificado_em = p_modificado, outlook_sincronizado_em = now()
   where id = p_id;
$$;

-- Aplica um evento vindo do Outlook (já convertido). Mudança local ainda não enviada vence.
create or replace function public.outlook_aplicar_evento(p_usuario uuid, p jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.compromissos;
  v_mod timestamptz := (p ->> 'modificado_em')::timestamptz;
begin
  select * into c from public.compromissos where dono_id = p_usuario and id_externo = p ->> 'id_externo';
  if coalesce((p ->> 'removido')::boolean, false) then
    if c.id is not null and not c.cancelado then
      update public.compromissos set cancelado = true, outlook_sincronizado_em = now() where id = c.id;
      return 'cancelado';
    end if;
    return 'ignorado';
  end if;
  if c.id is not null then
    if c.outlook_sincronizado_em is not null and c.atualizado_em > c.outlook_sincronizado_em then
      return 'local_pendente';
    end if;
    if v_mod is not null and c.outlook_modificado_em is not null and v_mod <= c.outlook_modificado_em then
      return 'sem_mudanca';
    end if;
    update public.compromissos
       set titulo = p ->> 'titulo', descricao = p ->> 'descricao', local = p ->> 'local', link = p ->> 'link',
           inicio = (p ->> 'inicio')::timestamptz, fim = (p ->> 'fim')::timestamptz,
           dia_inteiro = (p ->> 'dia_inteiro')::boolean,
           privado = (p ->> 'privado')::boolean or tipo = 'pessoal',
           cliente_id = case when (p ->> 'privado')::boolean then null else cliente_id end,
           oportunidade_id = case when (p ->> 'privado')::boolean then null else oportunidade_id end,
           cancelado = (p ->> 'cancelado')::boolean,
           outlook_modificado_em = v_mod, outlook_sincronizado_em = now()
     where id = c.id;
    return 'atualizado';
  end if;
  if coalesce((p ->> 'cancelado')::boolean, false) then
    return 'ignorado';
  end if;
  insert into public.compromissos (dono_id, criado_por, titulo, descricao, tipo, privado, inicio, fim, dia_inteiro,
                                   local, link, id_externo, origem, outlook_modificado_em, outlook_sincronizado_em)
  values (p_usuario, p_usuario, p ->> 'titulo', p ->> 'descricao', coalesce(p ->> 'tipo', 'evento'),
          (p ->> 'privado')::boolean, (p ->> 'inicio')::timestamptz, (p ->> 'fim')::timestamptz,
          (p ->> 'dia_inteiro')::boolean, p ->> 'local', p ->> 'link', p ->> 'id_externo', 'outlook', v_mod, now());
  return 'criado';
end;
$$;

revoke all on function public.outlook_pendentes(uuid) from public, anon, authenticated;
revoke all on function public.outlook_marcar(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.outlook_aplicar_evento(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.outlook_pendentes(uuid) to service_role;
grant execute on function public.outlook_marcar(uuid, text, timestamptz) to service_role;
grant execute on function public.outlook_aplicar_evento(uuid, jsonb) to service_role;

-- A cada 15 minutos o banco chama a rota de sincronização (endereço no Vault: url_app).
create or replace function public.rotina_outlook()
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
  if v_url is null or not exists (select 1 from public.integracoes_outlook where ativo) then
    return false;
  end if;
  perform net.http_post(
    url := v_url || '/api/integracoes/outlook/sincronizar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rotina-segredo', seguranca.segredo('rotina_segredo')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
  return true;
end;
$$;
revoke all on function public.rotina_outlook() from public, anon;
grant execute on function public.rotina_outlook() to authenticated;

select cron.schedule('bussola-outlook', '*/15 * * * *', $$select public.rotina_outlook()$$);
