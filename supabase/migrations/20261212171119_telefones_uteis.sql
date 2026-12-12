-- Módulo 31 — Telefones úteis: assistência 24h de cada seguradora (vários números) e a agenda de
-- telefones da Uniforte (0800 de sinistro e contatos com nome e função).
--
-- Uma tabela só:
--   * seguradora_id preenchido → telefone da seguradora ("descricao" diz o atendimento: assistência
--     24h auto, sinistro, guincho...). Escrita só do admin, como o resto do cadastro da seguradora.
--   * seguradora_id vazio → telefone da Uniforte. "nome" é a pessoa (vazio nos 0800) e "descricao"
--     é a função ou o atendimento. Qualquer usuário ativo cadastra (decisão de 02/12: todos editam).

create table public.telefones_uteis (
  id uuid primary key default gen_random_uuid(),
  seguradora_id uuid references public.seguradoras (id) on delete cascade,
  nome text check (nome is null or length(trim(nome)) between 2 and 120),
  descricao text not null check (length(trim(descricao)) between 2 and 120),
  numero text not null check (numero ~ '^[0-9 ()+.-]{8,20}$'),
  ordem integer not null default 0,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index telefones_uteis_seguradora_idx on public.telefones_uteis (seguradora_id, ordem);
create unique index telefones_uteis_unico
  on public.telefones_uteis (coalesce(seguradora_id, '00000000-0000-0000-0000-000000000000'::uuid),
                             regexp_replace(numero, '\D', '', 'g'), lower(coalesce(nome, '')));

create trigger telefones_uteis_atualizado_em before update on public.telefones_uteis
  for each row execute function seguranca.tocar_atualizado_em();
create trigger telefones_uteis_auditoria after insert or update or delete on public.telefones_uteis
  for each row execute function seguranca.registrar_auditoria();

alter table public.telefones_uteis enable row level security;

create policy "telefones_uteis: usuários ativos leem" on public.telefones_uteis
  for select to authenticated using ((select seguranca.usuario_ativo()));

-- Telefone de seguradora: só o admin. Telefone da Uniforte: qualquer usuário ativo.
create policy "telefones_uteis: insere" on public.telefones_uteis
  for insert to authenticated
  with check ((select seguranca.eh_admin()) or (seguradora_id is null and (select seguranca.usuario_ativo())));
create policy "telefones_uteis: altera" on public.telefones_uteis
  for update to authenticated
  using ((select seguranca.eh_admin()) or (seguradora_id is null and (select seguranca.usuario_ativo())))
  with check ((select seguranca.eh_admin()) or (seguradora_id is null and (select seguranca.usuario_ativo())));
create policy "telefones_uteis: exclui" on public.telefones_uteis
  for delete to authenticated
  using ((select seguranca.eh_admin()) or (seguradora_id is null and (select seguranca.usuario_ativo())));

grant select, insert, update, delete on public.telefones_uteis to authenticated;

-- Os dois 0800 de sinistro de transporte/carga da Uniforte (atendimento 24h).
insert into public.telefones_uteis (seguradora_id, nome, descricao, numero, ordem, criado_por) values
  (null, null, 'Sinistro de transporte/carga – atendimento 24h Uniforte', '0800-770-9400', 1, null),
  (null, null, 'Sinistro de transporte/carga – atendimento 24h Uniforte', '0800-770-9402', 2, null);
