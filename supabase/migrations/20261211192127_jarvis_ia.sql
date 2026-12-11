-- =====================================================================================
-- Módulo 15.1 — Jarvis com IA (D160)
-- Configuração da IA (uma linha) e registro de uso (custo por conversa). O registro NÃO guarda
-- perguntas nem respostas: só quem, quando, modelo, tokens e custo. Retenção: 13 meses.
-- =====================================================================================

create table public.ia_config (
  id boolean primary key default true check (id),
  ligada boolean not null default true,
  modelo text not null default 'claude-sonnet-5-5' check (modelo in ('claude-sonnet-5-5', 'claude-haiku-5-5')),
  cotacao_dolar numeric(8, 4) not null default 6.00 check (cotacao_dolar > 0 and cotacao_dolar < 100),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id) on delete set null
);
comment on table public.ia_config is 'Configuração da IA do Jarvis (uma linha). O teto mensal vem da variável IA_TETO_MENSAL_BRL.';
insert into public.ia_config (id) values (true);

alter table public.ia_config enable row level security;
create policy "ia_config: usuários leem" on public.ia_config
  for select to authenticated using ((select seguranca.usuario_ativo()));
-- Alteração só pela função abaixo (admin).

create table public.ia_uso (
  id bigint generated always as identity primary key,
  usuario_id uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  modelo text not null,
  tokens_entrada int not null default 0 check (tokens_entrada >= 0),
  tokens_saida int not null default 0 check (tokens_saida >= 0),
  custo_usd numeric(12, 6) not null default 0 check (custo_usd >= 0),
  custo_brl numeric(12, 4) not null default 0 check (custo_brl >= 0)
);
comment on table public.ia_uso is 'Uso da IA do Jarvis: custo de cada conversa. Sem o texto das perguntas e respostas.';
create index ia_uso_criado_idx on public.ia_uso (criado_em);

alter table public.ia_uso enable row level security;
create policy "ia_uso: admin lê tudo, cada um o seu" on public.ia_uso
  for select to authenticated using ((select seguranca.eh_admin()) or usuario_id = (select auth.uid()));
-- Gravação só pela função abaixo.

-- Registra o custo de uma resposta da IA (com a sessão de quem perguntou).
create or replace function public.ia_registrar_uso(p_modelo text, p_entrada int, p_saida int, p_custo_usd numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  insert into public.ia_uso (usuario_id, modelo, tokens_entrada, tokens_saida, custo_usd, custo_brl)
  values (auth.uid(), left(p_modelo, 60), greatest(coalesce(p_entrada, 0), 0), greatest(coalesce(p_saida, 0), 0),
          greatest(coalesce(p_custo_usd, 0), 0),
          round(greatest(coalesce(p_custo_usd, 0), 0) * (select c.cotacao_dolar from public.ia_config c), 4));
  -- Retenção: 13 meses.
  delete from public.ia_uso where criado_em < now() - interval '13 months';
end;
$$;
revoke all on function public.ia_registrar_uso(text, int, int, numeric) from public, anon;
grant execute on function public.ia_registrar_uso(text, int, int, numeric) to authenticated;

-- Gasto da equipe no mês corrente (São Paulo), em reais: para respeitar o teto.
create or replace function public.ia_gasto_mes()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when seguranca.usuario_ativo() then
    coalesce((select sum(u.custo_brl) from public.ia_uso u
               where u.criado_em >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'), 0)
  end
$$;
revoke all on function public.ia_gasto_mes() from public, anon;
grant execute on function public.ia_gasto_mes() to authenticated;

-- Resumo para a tela de Configurações → Jarvis (admin): gasto e conversas por pessoa no mês.
create or replace function public.ia_resumo_mes()
returns table (usuario text, conversas bigint, tokens_entrada bigint, tokens_saida bigint, custo_brl numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p.nome, '(removido)'), count(*), sum(u.tokens_entrada), sum(u.tokens_saida), sum(u.custo_brl)
    from public.ia_uso u
    left join public.perfis p on p.id = u.usuario_id
   where seguranca.eh_admin()
     and u.criado_em >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'
   group by 1
   order by 5 desc
$$;
revoke all on function public.ia_resumo_mes() from public, anon;
grant execute on function public.ia_resumo_mes() to authenticated;

-- Admin liga/desliga, troca o modelo e ajusta a cotação.
create or replace function public.ia_salvar_config(p_ligada boolean, p_modelo text, p_cotacao numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.eh_admin() then
    raise exception 'Só o administrador altera a IA.' using errcode = '42501';
  end if;
  update public.ia_config
     set ligada = coalesce(p_ligada, ligada), modelo = coalesce(p_modelo, modelo),
         cotacao_dolar = coalesce(p_cotacao, cotacao_dolar), atualizado_em = now(), atualizado_por = auth.uid()
   where id;
end;
$$;
revoke all on function public.ia_salvar_config(boolean, text, numeric) from public, anon;
grant execute on function public.ia_salvar_config(boolean, text, numeric) to authenticated;
