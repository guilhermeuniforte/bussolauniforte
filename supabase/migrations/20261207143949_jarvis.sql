-- Módulo 15 — Jarvis (assistente) no modo gratuito: sem IA, entende comandos em português por regras.
-- "Treinar o Jarvis": atalhos (frase → comando que ele já entende), pessoais ou para a equipe toda,
-- e a lista das frases que ele não entendeu, para ensinar. A IA continua desligada (D13).

create table public.jarvis_atalhos (
  id uuid primary key default gen_random_uuid(),
  frase text not null check (length(trim(frase)) between 2 and 120),
  frase_normalizada text not null check (length(frase_normalizada) between 2 and 120),
  comando text not null check (length(trim(comando)) between 2 and 300),
  usuario_id uuid references public.perfis (id) on delete cascade, -- nulo = vale para todos
  usos int not null default 0,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index jarvis_atalhos_frase_idx
  on public.jarvis_atalhos (coalesce(usuario_id, '00000000-0000-0000-0000-000000000000'::uuid), frase_normalizada);
comment on table public.jarvis_atalhos is 'Atalhos ensinados ao Jarvis: frase → comando. usuario_id nulo = da equipe.';

alter table public.jarvis_atalhos enable row level security;
-- Vê os da equipe e os próprios.
create policy "jarvis_atalhos: lê os da equipe e os próprios" on public.jarvis_atalhos
  for select to authenticated
  using ((select seguranca.usuario_ativo()) and (usuario_id is null or usuario_id = (select auth.uid())));
-- Cria para si; para a equipe, qualquer usuário ativo (decisão: todos editam tudo).
create policy "jarvis_atalhos: cria para si ou para a equipe" on public.jarvis_atalhos
  for insert to authenticated
  with check ((select seguranca.usuario_ativo()) and (usuario_id is null or usuario_id = (select auth.uid())));
create policy "jarvis_atalhos: altera os da equipe e os próprios" on public.jarvis_atalhos
  for update to authenticated
  using ((select seguranca.usuario_ativo()) and (usuario_id is null or usuario_id = (select auth.uid())))
  with check ((select seguranca.usuario_ativo()) and (usuario_id is null or usuario_id = (select auth.uid())));
create policy "jarvis_atalhos: exclui os da equipe e os próprios" on public.jarvis_atalhos
  for delete to authenticated
  using ((select seguranca.usuario_ativo()) and (usuario_id is null or usuario_id = (select auth.uid())));

create trigger jarvis_atalhos_auditoria after insert or update or delete on public.jarvis_atalhos
  for each row execute function seguranca.registrar_auditoria();
create trigger jarvis_atalhos_atualizado_em before update on public.jarvis_atalhos
  for each row execute function seguranca.tocar_atualizado_em();

-- Conta o uso do atalho sem passar pela auditoria a cada comando.
create or replace function public.jarvis_usar_atalho(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.jarvis_atalhos set usos = usos + 1
   where id = p_id and (usuario_id is null or usuario_id = auth.uid()) and seguranca.usuario_ativo();
$$;
revoke all on function public.jarvis_usar_atalho(uuid) from public, anon;
grant execute on function public.jarvis_usar_atalho(uuid) to authenticated;

-- Frases que o Jarvis não entendeu (cada um vê só as suas). Podem citar clientes: guardadas por 60 dias.
create table public.jarvis_nao_entendidas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  frase text not null check (length(frase) between 1 and 300),
  frase_normalizada text not null check (length(frase_normalizada) <= 300),
  vezes int not null default 1,
  ultima_vez timestamptz not null default now()
);
create unique index jarvis_nao_entendidas_idx on public.jarvis_nao_entendidas (usuario_id, frase_normalizada);
comment on table public.jarvis_nao_entendidas is 'Frases não entendidas, por usuário, para ensinar atalhos. Apagadas após 60 dias.';

alter table public.jarvis_nao_entendidas enable row level security;
create policy "jarvis_nao_entendidas: dono lê" on public.jarvis_nao_entendidas
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "jarvis_nao_entendidas: dono apaga" on public.jarvis_nao_entendidas
  for delete to authenticated using (usuario_id = (select auth.uid()));

create or replace function public.jarvis_registrar_nao_entendida(p_frase text, p_normalizada text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.jarvis_nao_entendidas (usuario_id, frase, frase_normalizada)
  select auth.uid(), left(p_frase, 300), left(p_normalizada, 300)
   where auth.uid() is not null and seguranca.usuario_ativo() and length(trim(p_frase)) > 0
  on conflict (usuario_id, frase_normalizada)
  do update set vezes = public.jarvis_nao_entendidas.vezes + 1, ultima_vez = now(), frase = excluded.frase;
$$;
revoke all on function public.jarvis_registrar_nao_entendida(text, text) from public, anon;
grant execute on function public.jarvis_registrar_nao_entendida(text, text) to authenticated;

-- Retenção: frases não entendidas somem depois de 60 dias (LGPD).
select cron.schedule('bussola-jarvis-limpeza', '20 9 * * *',
  $$delete from public.jarvis_nao_entendidas where ultima_vez < now() - interval '60 days'$$);
