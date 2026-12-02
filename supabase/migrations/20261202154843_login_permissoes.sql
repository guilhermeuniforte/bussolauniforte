-- Módulo 1 — Banco, login e permissões
--
-- perfis      : um por usuário do Supabase Auth (criado automaticamente)
-- auditoria   : registro só de inserção (ninguém edita nem apaga)
-- seguranca.* : funções de permissão usadas pelas políticas RLS de todos os módulos
--
-- Visibilidade (D04): todo usuário ATIVO vê e edita tudo. A regra mora em
-- seguranca.pode_ver_cliente() / pode_editar_cliente(); restringir no futuro é mudar só elas.

-- =====================================================================================
-- Esquema privado das funções de segurança (não exposto pela API REST)
-- =====================================================================================
create schema if not exists seguranca;
revoke all on schema seguranca from public;
grant usage on schema seguranca to authenticated, service_role;

-- =====================================================================================
-- perfis
-- =====================================================================================
create type public.papel_usuario as enum ('admin', 'corretor');

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 120),
  email text not null unique,
  papel public.papel_usuario not null default 'corretor',
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.perfis is 'Usuários do sistema (1 por auth.users). Criado por trigger no cadastro.';

-- E-mails que entram como admin no primeiro acesso.
create table seguranca.admins_iniciais (email text primary key);
insert into seguranca.admins_iniciais (email) values ('guilherme@uniforteseguros.com.br');
alter table seguranca.admins_iniciais enable row level security; -- só funções internas leem

-- =====================================================================================
-- Funções de permissão (SECURITY DEFINER para não depender do RLS de perfis)
-- =====================================================================================
create or replace function seguranca.usuario_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p where p.id = (select auth.uid()) and p.ativo
  );
$$;

create or replace function seguranca.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
    where p.id = (select auth.uid()) and p.ativo and p.papel = 'admin'
  );
$$;

-- Hoje: qualquer usuário ativo. O parâmetro já existe para a regra futura por carteira.
create or replace function seguranca.pode_ver_cliente(cliente_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select seguranca.usuario_ativo();
$$;

create or replace function seguranca.pode_editar_cliente(cliente_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select seguranca.usuario_ativo();
$$;

-- =====================================================================================
-- auditoria (somente inserção)
-- =====================================================================================
create table public.auditoria (
  id bigint generated always as identity primary key,
  -- Sem chave estrangeira de propósito: a auditoria nunca é alterada, nem para limpar o usuário.
  usuario_id uuid,
  acao text not null check (acao in (
    'insert', 'update', 'delete', 'visualizacao_sensivel', 'login', 'logout',
    'convite', 'ativacao', 'desativacao', 'link_redefinicao'
  )),
  tabela text,
  registro_id text,
  dados_antes jsonb,
  dados_depois jsonb,
  origem text not null default 'web' check (origem in ('web', 'whatsapp', 'ia', 'sistema')),
  criado_em timestamptz not null default now()
);

comment on table public.auditoria is
  'Registro de auditoria. Só aceita inserção. Eventos privados (agenda pessoal) entram sem conteúdo (D12).';

create index auditoria_criado_em_idx on public.auditoria (criado_em desc);
create index auditoria_registro_idx on public.auditoria (tabela, registro_id);
create index auditoria_usuario_idx on public.auditoria (usuario_id);

-- Ninguém altera nem apaga, nem pela chave secreta.
revoke update, delete, truncate on public.auditoria from anon, authenticated, service_role;

create or replace function seguranca.bloquear_alteracao_auditoria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'A auditoria não pode ser alterada nem apagada.';
end;
$$;

create trigger auditoria_somente_insercao
  before update or delete on public.auditoria
  for each row execute function seguranca.bloquear_alteracao_auditoria();

create trigger auditoria_sem_truncate
  before truncate on public.auditoria
  for each statement execute function seguranca.bloquear_alteracao_auditoria();

-- Origem da ação: o servidor pode definir com set_config('app.origem', 'ia', true).
create or replace function seguranca.origem_atual()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('app.origem', true), ''), 'web');
$$;

-- Trigger genérico: ligar em cada tabela de negócio com
--   create trigger <tabela>_auditoria after insert or update or delete on public.<tabela>
--     for each row execute function seguranca.registrar_auditoria();
-- Registros privados (coluna privado = true ou categoria = 'pessoal') entram SEM conteúdo.
create or replace function seguranca.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  antes jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  depois jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  linha jsonb := coalesce(depois, antes);
  privado boolean :=
    coalesce((antes ->> 'privado')::boolean, false)
    or coalesce((depois ->> 'privado')::boolean, false)
    or coalesce(antes ->> 'categoria', '') = 'pessoal'
    or coalesce(depois ->> 'categoria', '') = 'pessoal';
begin
  -- Update que não mudou nada não gera registro.
  if tg_op = 'UPDATE' and antes = depois then
    return new;
  end if;

  insert into public.auditoria (usuario_id, acao, tabela, registro_id, dados_antes, dados_depois, origem)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    linha ->> 'id',
    case when privado then null else antes end,
    case when privado then null else depois end,
    seguranca.origem_atual()
  );
  return coalesce(new, old);
end;
$$;

-- Registro de acessos feito pelo próprio usuário (login, logout, visualização de dado sensível).
create or replace function public.registrar_acesso(
  acao text,
  tabela text default null,
  registro_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if acao not in ('login', 'logout', 'visualizacao_sensivel') then
    raise exception 'Ação de acesso inválida: %', acao;
  end if;
  if not seguranca.usuario_ativo() then
    raise exception 'Usuário inativo ou sem sessão.';
  end if;
  insert into public.auditoria (usuario_id, acao, tabela, registro_id, origem)
  values ((select auth.uid()), acao, tabela, registro_id, seguranca.origem_atual());
end;
$$;

revoke all on function public.registrar_acesso(text, text, text) from public, anon;
grant execute on function public.registrar_acesso(text, text, text) to authenticated;

alter table public.auditoria enable row level security;

create policy "auditoria: só o admin lê"
  on public.auditoria for select to authenticated
  using ((select seguranca.eh_admin()));
-- Sem política de insert/update/delete: a gravação é feita só pelas funções acima
-- (SECURITY DEFINER) e pelo servidor com a chave secreta.

-- =====================================================================================
-- Criação automática do perfil no cadastro (convite)
-- =====================================================================================
create or replace function seguranca.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  email_normalizado text := lower(new.email);
begin
  insert into public.perfis (id, nome, email, papel)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), split_part(email_normalizado, '@', 1)),
    email_normalizado,
    case
      when exists (select 1 from seguranca.admins_iniciais a where a.email = email_normalizado)
        then 'admin'::public.papel_usuario
      else 'corretor'::public.papel_usuario
    end
  );
  return new;
end;
$$;

create trigger ao_criar_usuario_criar_perfil
  after insert on auth.users
  for each row execute function seguranca.criar_perfil();

-- =====================================================================================
-- Proteções de perfis
-- =====================================================================================
create or replace function seguranca.proteger_perfis()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  new.email := old.email; -- o e-mail é o do login; não muda por aqui

  -- Só o admin muda papel e situação. Chamadas sem usuário (servidor/sistema) passam.
  if (select auth.uid()) is not null and not seguranca.eh_admin()
     and (new.papel <> old.papel or new.ativo <> old.ativo) then
    raise exception 'Só o administrador altera papel ou situação de um usuário.';
  end if;

  -- O admin não pode se desativar nem tirar o próprio papel de admin.
  if old.id = (select auth.uid()) and (not new.ativo or new.papel <> 'admin') and old.papel = 'admin' then
    raise exception 'Você não pode desativar a si mesmo nem remover o seu papel de administrador.';
  end if;

  -- Sempre sobra pelo menos um admin ativo.
  if old.papel = 'admin' and old.ativo and (new.papel <> 'admin' or not new.ativo)
     and not exists (
       select 1 from public.perfis p
       where p.id <> old.id and p.papel = 'admin' and p.ativo
     ) then
    raise exception 'O sistema precisa de pelo menos um administrador ativo.';
  end if;

  return new;
end;
$$;

create trigger perfis_protecoes
  before update on public.perfis
  for each row execute function seguranca.proteger_perfis();

create trigger perfis_auditoria
  after insert or update or delete on public.perfis
  for each row execute function seguranca.registrar_auditoria();

alter table public.perfis enable row level security;

create policy "perfis: usuários ativos veem todos; cada um vê o próprio"
  on public.perfis for select to authenticated
  using ((select seguranca.usuario_ativo()) or id = (select auth.uid()));

create policy "perfis: admin edita qualquer um; usuário ativo edita o próprio"
  on public.perfis for update to authenticated
  using ((select seguranca.eh_admin()) or (id = (select auth.uid()) and (select seguranca.usuario_ativo())))
  with check ((select seguranca.eh_admin()) or (id = (select auth.uid()) and (select seguranca.usuario_ativo())));
-- Sem insert (feito pelo trigger) e sem delete (desativar em vez de apagar).

-- =====================================================================================
-- backups_execucoes: troca a política provisória do Módulo 0 por "só o admin lê"
-- =====================================================================================
drop policy "backups_execucoes: leitura bloqueada até o Módulo 1" on public.backups_execucoes;

create policy "backups_execucoes: só o admin lê"
  on public.backups_execucoes for select to authenticated
  using ((select seguranca.eh_admin()));

-- =====================================================================================
-- Permissões finais das funções internas
-- =====================================================================================
revoke all on all functions in schema seguranca from public, anon;
grant execute on all functions in schema seguranca to authenticated, service_role;
