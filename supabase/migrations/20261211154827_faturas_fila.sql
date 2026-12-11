-- =====================================================================================
-- Módulo 25.3 — Fila de e-mails de fatura (D158)
-- A leitura rápida das caixas só anota o e-mail que parece fatura (sem baixar nada); uma rotina
-- própria (a cada 5 minutos) baixa o PDF, acha a apólice e marca a fatura, com novas tentativas.
-- Uma varredura diária confere o mês nas caixas de entrada e de enviados.
-- =====================================================================================

create table public.faturas_fila (
  id uuid primary key default gen_random_uuid(),
  -- Mesmo e-mail em várias caixas (Francisco e Marco Túlio em cópia) entra uma vez só.
  chave text not null unique,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  mensagem_id text not null,
  pasta text not null check (pasta in ('entrada', 'enviados')),
  assunto text not null default '',
  remetente text not null default '',
  remetente_nome text,
  enviado_em timestamptz not null,
  email_link text,
  situacao text not null default 'pendente'
    check (situacao in ('pendente', 'processando', 'identificada', 'sem_apolice', 'erro', 'dispensada')),
  tentativas int not null default 0,
  proxima_tentativa_em timestamptz not null default now(),
  ultimo_erro text,
  faturas_marcadas int not null default 0,
  processado_em timestamptz,
  criado_em timestamptz not null default now()
);
comment on table public.faturas_fila is
  'E-mails que parecem fatura, à espera da leitura do PDF. Guarda só o assunto (sem o texto do e-mail).';
create index faturas_fila_pendentes_idx on public.faturas_fila (enviado_em)
  where situacao in ('pendente', 'processando', 'erro');
create index faturas_fila_enviado_idx on public.faturas_fila (enviado_em);

alter table public.faturas_fila enable row level security;
-- Todos os usuários ativos veem (D04). Gravação só pelas funções abaixo e pela chave secreta.
create policy "faturas_fila: usuários leem" on public.faturas_fila
  for select to authenticated using ((select seguranca.usuario_ativo()));

alter table public.integracoes_outlook add column faturas_varredura_em timestamptz;

-- Anota um e-mail na fila (sem duplicar). Só a rotina (chave secreta) chama.
create or replace function public.fatura_fila_enfileirar(p_usuario uuid, p jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.faturas_fila (chave, usuario_id, mensagem_id, pasta, assunto, remetente, remetente_nome,
                                   enviado_em, email_link)
  values (left(p ->> 'chave', 500), p_usuario, p ->> 'mensagem_id', p ->> 'pasta', left(coalesce(p ->> 'assunto', ''), 300),
          lower(left(coalesce(p ->> 'remetente', ''), 300)), left(p ->> 'remetente_nome', 200),
          (p ->> 'enviado_em')::timestamptz, left(p ->> 'email_link', 2000))
  on conflict (chave) do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;
revoke all on function public.fatura_fila_enfileirar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.fatura_fila_enfileirar(uuid, jsonb) to service_role;

-- Pega os próximos da fila (do mais antigo ao mais novo) e marca como "processando".
-- Itens presos em "processando" há mais de 10 minutos (rodada que caiu) voltam para a fila.
create or replace function public.fatura_fila_proximos(p_limite int default 5)
returns setof public.faturas_fila
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Rodada que caiu na 5ª tentativa: vai para "não identificadas" com erro.
  update public.faturas_fila
     set situacao = 'erro', ultimo_erro = coalesce(ultimo_erro, 'A leitura não terminou.')
   where situacao = 'processando' and tentativas >= 5 and proxima_tentativa_em <= now();
  return query
  update public.faturas_fila f
     set situacao = 'processando', tentativas = f.tentativas + 1, proxima_tentativa_em = now() + interval '10 minutes'
   where f.id in (
     select x.id from public.faturas_fila x
      where x.situacao in ('pendente', 'erro', 'processando') and x.tentativas < 5
        and x.proxima_tentativa_em <= now()
      order by x.enviado_em
      limit greatest(1, least(coalesce(p_limite, 5), 50))
      for update skip locked)
  returning f.*;
end;
$$;
revoke all on function public.fatura_fila_proximos(int) from public, anon, authenticated;
grant execute on function public.fatura_fila_proximos(int) to service_role;

-- Resultado da leitura. Erro tenta de novo mais tarde (10, 20, 40, 80 minutos); na 5ª fica
-- na lista "não identificadas" da tela de Faturamento.
create or replace function public.fatura_fila_concluir(p_id uuid, p_situacao text, p_marcadas int, p_erro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.faturas_fila f
     set situacao = case when p_situacao = 'processando' then 'pendente' else p_situacao end,
         -- Devolvido sem ler (faltou tempo na rodada): não gasta tentativa.
         tentativas = case when p_situacao = 'processando' then greatest(f.tentativas - 1, 0) else f.tentativas end,
         faturas_marcadas = f.faturas_marcadas + coalesce(p_marcadas, 0),
         ultimo_erro = case when p_situacao = 'erro' then left(p_erro, 300) end,
         processado_em = case when p_situacao in ('identificada', 'sem_apolice') then now() end,
         proxima_tentativa_em = case when p_situacao = 'erro'
                                     then now() + make_interval(mins => 10 * power(2, greatest(f.tentativas - 1, 0))::int)
                                     else now() end
   where f.id = p_id;
end;
$$;
revoke all on function public.fatura_fila_concluir(uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.fatura_fila_concluir(uuid, text, int, text) to service_role;

-- Tela de Faturamento: e-mails de fatura em que a apólice não foi achada (ou que deram erro 5
-- vezes) e quantos ainda estão na fila. Mês = mês do envio.
create or replace function public.faturas_nao_identificadas(p_mes date)
returns table (id uuid, assunto text, remetente text, remetente_nome text, enviado_em timestamptz,
               email_link text, situacao text, ultimo_erro text)
language sql
stable
set search_path = ''
as $$
  select f.id, f.assunto, f.remetente, f.remetente_nome, f.enviado_em, f.email_link, f.situacao, f.ultimo_erro
    from public.faturas_fila f
   where (select seguranca.usuario_ativo())
     and f.enviado_em >= date_trunc('month', p_mes::timestamp) at time zone 'America/Sao_Paulo'
     and f.enviado_em < (date_trunc('month', p_mes::timestamp) + interval '1 month') at time zone 'America/Sao_Paulo'
     and (f.situacao = 'sem_apolice' or (f.situacao = 'erro' and f.tentativas >= 5))
   order by f.enviado_em desc
$$;
revoke all on function public.faturas_nao_identificadas(date) from public, anon;
grant execute on function public.faturas_nao_identificadas(date) to authenticated;

create or replace function public.faturas_fila_aguardando()
returns int
language sql
stable
set search_path = ''
as $$
  select count(*)::int from public.faturas_fila f
   where (select seguranca.usuario_ativo())
     and (f.situacao in ('pendente', 'processando') or (f.situacao = 'erro' and f.tentativas < 5))
$$;
revoke all on function public.faturas_fila_aguardando() from public, anon;
grant execute on function public.faturas_fila_aguardando() to authenticated;

-- "Não é fatura" / "já marquei à mão": some da lista.
create or replace function public.fatura_fila_dispensar(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.faturas_fila set situacao = 'dispensada', processado_em = now()
   where id = p_id and situacao in ('sem_apolice', 'erro');
  if not found then
    raise exception 'E-mail não encontrado na lista.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.fatura_fila_dispensar(uuid) from public, anon;
grant execute on function public.fatura_fila_dispensar(uuid) to authenticated;

-- Retenção: a fila guarda 180 dias.
create or replace function seguranca.limpar_faturas_fila()
returns int
language sql
security definer
set search_path = ''
as $$
  with x as (delete from public.faturas_fila where criado_em < now() - interval '180 days' returning 1)
  select count(*)::int from x
$$;
revoke all on function seguranca.limpar_faturas_fila() from public, anon, authenticated;

-- Rotina a cada 5 minutos (o administrador também pode rodar à mão).
create or replace function public.rotina_faturas_fila()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  perform seguranca.limpar_faturas_fila();
  return seguranca.chamar_app('/api/rotinas/faturas');
end;
$$;
revoke all on function public.rotina_faturas_fila() from public, anon;
grant execute on function public.rotina_faturas_fila() to authenticated;

select cron.schedule('bussola-faturas-fila', '*/5 * * * *', $$select public.rotina_faturas_fila()$$);
