# Backup e recuperação

## Onde ficam as cópias (regra 3-2-1)

| #   | Onde                                | Frequência             | O que tem                                                         | Guarda                            |
| --- | ----------------------------------- | ---------------------- | ----------------------------------------------------------------- | --------------------------------- |
| 1   | Supabase (produção)                 | contínuo               | o sistema em uso                                                  | —                                 |
| 2   | **Máquina Windows no escritório**   | **diário, 02:30**      | banco + usuários de login + arquivos do Storage + código          | 7 diários, 4 semanais, 12 mensais |
| 3   | GitHub Actions (fora do escritório) | semanal, domingo 03:23 | banco completo (papéis, estrutura e dados), criptografado com age | 35 dias                           |

A máquina local cobre o dia a dia ("preciso do arquivo de ontem"). O GitHub cobre o desastre no
escritório (roubo, incêndio, pane). Os arquivos do Storage só estão na cópia 2; se o Storage
crescer, avaliar uma cópia externa deles (ex.: Cloudflare R2 grátis).

## Painel e alertas

Cada backup avisa o sistema (`POST /api/backup/heartbeat`) e fica registrado em
`backups_execucoes`. O painel do admin mostra o último backup de cada origem e o último teste de
restauração. **Alerta no celular do admin** quando:

- passar de 26 h sem backup bem-sucedido da máquina local;
- passar de 8 dias sem backup semanal do GitHub;
- passar de 8 dias sem teste de restauração bem-sucedido;
- qualquer execução terminar com falha.

(O painel e os alertas são construídos nos Módulos 1, 7 e 17; a tabela e a rota já existem.)

## Máquina local (Windows)

### Recomendações de hardware e local

- Mini PC ou desktop simples com Windows 11 Pro (para o BitLocker), 8 GB de RAM e um **segundo
  disco** (SSD ou HD de 1 TB) só para os backups.
- **Nobreak**, cabo de rede (não Wi-Fi) e lugar fechado, fora da vista de clientes.
- **BitLocker ligado nos dois discos.** A máquina guarda uma cópia completa dos dados dos clientes
  (LGPD). Guarde a chave de recuperação do BitLocker fora da máquina.
- Usuário do Windows exclusivo para o backup, com senha forte; acesso só do Guilherme.
- Atualizações automáticas do Windows ligadas, com reinício fora do horário do backup.

### Instalação (passo a passo)

1. Copie a pasta `backup-local/` do repositório para `C:\BussolaBackup\scripts`.
2. Copie `config.exemplo.ps1` para `config.ps1` e preencha (Project ID, host do pooler,
   endpoint S3, endereço do repositório). Não tem segredo nesse arquivo.
3. Abra o PowerShell **como administrador** na pasta e rode:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   .\instalar.ps1
   ```
   Ele instala PostgreSQL 17, restic, rclone e Git (winget), desliga a suspensão e cria as tarefas.
   Na instalação do PostgreSQL, anote a senha do usuário `postgres`.
4. Feche e abra o PowerShell (normal, não admin) e rode `.\configurar-segredos.ps1`. Ele pede:
   - senha do banco de produção (Supabase > Project Settings > Database);
   - chaves S3 do Storage (Supabase > Storage > S3 Access Keys);
   - token do GitHub **só leitura** (fine-grained, apenas este repositório, Contents: Read);
   - `BACKUP_HEARTBEAT_TOKEN` (o mesmo da Vercel);
   - senha do restic (**crie uma forte e guarde uma cópia fora da máquina**: sem ela os backups
     não abrem);
   - senha do `postgres` local.
     Os segredos ficam em `segredos.clixml`, protegido pelo Windows: só esse usuário, nessa
     máquina, consegue abrir.
5. Teste: `Start-ScheduledTask "Bussola - Backup diario"` e depois
   `Start-ScheduledTask "Bussola - Teste de restauracao"`. Confira os logs em
   `D:\BussolaBackup\logs` e o registro no painel.

### O que cada execução faz

**Diária (`backup-diario.ps1`)**

1. `pg_dump` do schema `public` (estrutura + dados) e dos usuários de login (`auth.users`,
   `auth.identities`), mais a contagem de linhas de cada tabela.
2. `rclone sync` do Storage via S3 — **incremental**: só baixa arquivos novos ou alterados, para não
   estourar o limite de 5 GB/mês de download do Supabase grátis.
3. Espelho do repositório do GitHub empacotado em `codigo.bundle`.
4. `restic backup` de tudo (criptografado, com deduplicação) e `restic forget --prune` com a
   retenção configurada.
5. Aviso ao sistema (sucesso ou falha).

**Semanal (`testar-restauracao.ps1`)**

1. Recupera a versão mais recente do restic.
2. Restaura o banco num PostgreSQL local (`bussola_teste`).
3. Confere se a contagem de linhas de cada tabela bate com a do dia do backup.
4. `restic check` numa amostra de 5% dos dados.
5. Aviso ao sistema com `restauracaoTestada = true`.

## Backup semanal no GitHub

Configuração em Settings > Secrets and variables > Actions:

| Tipo     | Nome                     | Valor                                                   |
| -------- | ------------------------ | ------------------------------------------------------- |
| Secret   | `SUPABASE_DB_URL_PROD`   | string de conexão do pooler em modo sessão (porta 5432) |
| Secret   | `BACKUP_HEARTBEAT_TOKEN` | o mesmo da Vercel                                       |
| Variable | `AGE_PUBLIC_KEY`         | chave **pública** age (`age1...`)                       |

Gerar o par de chaves age (uma vez, no computador do Guilherme):
`age-keygen -o bussola-backup.key`. A linha "public key" vai para o GitHub; o arquivo
`bussola-backup.key` (chave privada) fica **fora do GitHub**, num pendrive guardado e num
gerenciador de senhas. Sem ele, o backup do GitHub não abre.

Os artefatos do GitHub contam no limite de armazenamento grátis do Actions; se apertar, reduzir a
retenção de 35 dias.

## Recuperação (resumo)

O roteiro completo e cronometrado fica em `docs/RECUPERACAO.md` (Módulo 17). Em linhas gerais:

1. Criar um projeto Supabase novo (ou usar o existente, se só os dados se perderam).
2. Aplicar as migrations do repositório (`supabase db push`): a estrutura vem do código.
3. Carregar os dados: `pg_restore --data-only` do `public.dump` e do `auth-usuarios.dump`
   (máquina local) ou `psql -f data.sql` (backup do GitHub, após `age -d`).
4. Reenviar os arquivos do Storage com `rclone sync` no sentido contrário.
5. Atualizar as variáveis na Vercel, se o projeto Supabase mudou.

Os valores das variáveis de ambiente de produção ficam na Vercel; mantenha uma cópia no
gerenciador de senhas do Guilherme.

## Cloudflare R2 (Módulo 47)

Desde 21/12/2026 os arquivos novos ficam no bucket `bussola-prod` do Cloudflare R2. A máquina de
backup sincroniza o bucket em `storage-r2` (rclone, incremental) e inclui a pasta no restic. Para
ligar: preencha `R2Endpoint`/`R2Bucket` no `config.ps1` e rode `configurar-segredos.ps1` com as
chaves de um token **só de leitura** do R2. Restauração: `rclone sync` no sentido contrário.
