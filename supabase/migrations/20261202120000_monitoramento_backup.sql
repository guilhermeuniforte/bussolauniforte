-- Módulo 0 — Infraestrutura: registro das execuções de backup.
-- A máquina local (Windows) e o backup semanal do GitHub avisam o sistema a cada execução,
-- pela rota /api/backup/heartbeat. O painel do admin (Módulo 1+) mostra o último backup
-- e alerta quando passar de 26 h sem um backup bem-sucedido.

create table public.backups_execucoes (
  id bigint generated always as identity primary key,
  origem text not null check (origem in ('maquina_local', 'github_semanal')),
  maquina text,
  status text not null check (status in ('sucesso', 'falha')),
  iniciado_em timestamptz not null,
  concluido_em timestamptz not null,
  tamanho_banco_bytes bigint,
  arquivos_storage integer,
  restauracao_testada boolean not null default false,
  mensagem text,
  criado_em timestamptz not null default now()
);

comment on table public.backups_execucoes is
  'Execuções de backup (máquina local diária e GitHub semanal). Escrita só pelo servidor (chave secreta).';

create index backups_execucoes_concluido_em_idx on public.backups_execucoes (concluido_em desc);

alter table public.backups_execucoes enable row level security;

-- Por enquanto ninguém lê pela API: só o servidor, com a chave secreta.
-- No Módulo 1 esta política é trocada por "somente admin lê" (usando eh_admin()).
create policy "backups_execucoes: leitura bloqueada até o Módulo 1"
  on public.backups_execucoes
  for select
  to authenticated
  using (false);
