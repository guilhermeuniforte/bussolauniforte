# Backup diário da Bússola (roda todo dia de madrugada pela tarefa agendada).
#
# 1. Banco de produção: estrutura + dados (pg_dump) e contagem de linhas por tabela.
# 2. Usuários de login (auth.users e auth.identities).
# 3. Arquivos do Storage: cópia INCREMENTAL (só baixa o que mudou; poupa o limite de 5 GB/mês).
# 4. Código: espelho do repositório do GitHub, empacotado num único arquivo (git bundle).
# 5. Tudo vai para o restic: criptografado, com versões de dias, semanas e meses.
# 6. Avisa o sistema (painel do admin). Se falhar, avisa a falha.

. (Join-Path $PSScriptRoot 'comum.ps1')

$Config = Carregar-Config
$log = Join-Path $Config.PastaLogs ("backup-{0:yyyy-MM-dd_HHmm}.log" -f (Get-Date))
Start-Transcript -Path $log | Out-Null
$inicio = Agora-Iso
$Segredos = $null

try {
  $Segredos = Carregar-Segredos
  $pg = $Config.PastaPostgres
  $banco = Join-Path $Config.PastaStaging 'banco'
  $storage = Join-Path $Config.PastaStaging 'storage'
  $storageR2 = Join-Path $Config.PastaStaging 'storage-r2'
  $codigo = Join-Path $Config.PastaStaging 'codigo'
  foreach ($p in @($banco, $storage, $storageR2)) { if (-not (Test-Path $p)) { New-Item -ItemType Directory $p | Out-Null } }

  # --- 1 e 2. Banco ---------------------------------------------------------------
  $env:PGPASSWORD = $Segredos.SenhaBanco
  $env:PGSSLMODE = 'require'
  $conexao = @('-h', $Config.BancoHost, '-p', $Config.BancoPorta, '-U', $Config.BancoUsuario, '-d', $Config.BancoNome)

  Executar "$pg\pg_dump.exe" ($conexao + @('-n', 'public', '-Fc', '--no-owner', '--no-privileges', '-f', "$banco\public.dump")) `
    'Exportando o banco (schema public)'

  Executar "$pg\pg_dump.exe" ($conexao + @('--data-only', '-t', 'auth.users', '-t', 'auth.identities', '-Fc', '-f', "$banco\auth-usuarios.dump")) `
    'Exportando os usuários de login'

  $sqlContagem = @"
select table_name,
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text::bigint as linhas
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name
"@
  Executar "$pg\psql.exe" ($conexao + @('-v', 'ON_ERROR_STOP=1', '--csv', '-c', $sqlContagem, '-o', "$banco\contagens.csv")) `
    'Contando as linhas de cada tabela'

  $tamanhoBanco = (Get-Item "$banco\public.dump").Length

  # --- 3. Storage (incremental) -----------------------------------------------------
  $env:RCLONE_CONFIG_SUPABASE_TYPE = 's3'
  $env:RCLONE_CONFIG_SUPABASE_PROVIDER = 'Other'
  $env:RCLONE_CONFIG_SUPABASE_ENDPOINT = $Config.StorageEndpoint
  $env:RCLONE_CONFIG_SUPABASE_REGION = $Config.StorageRegiao
  $env:RCLONE_CONFIG_SUPABASE_ACCESS_KEY_ID = $Segredos.StorageAccessKey
  $env:RCLONE_CONFIG_SUPABASE_SECRET_ACCESS_KEY = $Segredos.StorageSecretKey
  $env:RCLONE_CONFIG_SUPABASE_FORCE_PATH_STYLE = 'true'

  Executar 'rclone' @('sync', 'supabase:', $storage, '--fast-list', '--transfers', '4', '--checksum', '--log-level', 'NOTICE') `
    'Sincronizando os arquivos do Storage (só o que mudou)'
  # Cloudflare R2 (Módulo 47): só quando configurado.
  if ($Config.R2Endpoint -and $Config.R2Endpoint -notmatch 'COLOQUE' -and $Segredos.R2AccessKey) {
    $env:RCLONE_CONFIG_R2_TYPE = 's3'
    $env:RCLONE_CONFIG_R2_PROVIDER = 'Cloudflare'
    $env:RCLONE_CONFIG_R2_ENDPOINT = $Config.R2Endpoint
    $env:RCLONE_CONFIG_R2_ACCESS_KEY_ID = $Segredos.R2AccessKey
    $env:RCLONE_CONFIG_R2_SECRET_ACCESS_KEY = $Segredos.R2SecretKey
    Executar 'rclone' @('sync', "r2:$($Config.R2Bucket)", $storageR2, '--fast-list', '--transfers', '4', '--checksum', '--log-level', 'NOTICE') `
      'Sincronizando os arquivos do Cloudflare R2 (só o que mudou)'
  }
  $qtdArquivos = @(Get-ChildItem $storage, $storageR2 -Recurse -File).Count

  # --- 4. Código --------------------------------------------------------------------
  $cabecalhoGit = 'Authorization: Basic ' + [Convert]::ToBase64String(
    [System.Text.Encoding]::ASCII.GetBytes("x-access-token:$($Segredos.TokenGitHub)"))
  if (-not (Test-Path $codigo)) {
    Executar 'git' @('-c', "http.extraHeader=$cabecalhoGit", 'clone', '--mirror', '--quiet', $Config.RepositorioGit, $codigo) `
      'Clonando o repositório (primeira vez)'
  } else {
    Executar 'git' @('-C', $codigo, '-c', "http.extraHeader=$cabecalhoGit", 'remote', 'update', '--prune') `
      'Atualizando o código'
  }
  Executar 'git' @('-C', $codigo, 'bundle', 'create', (Join-Path $Config.PastaStaging 'codigo.bundle'), '--all') 'Empacotando o código'

  # --- 5. restic --------------------------------------------------------------------
  Configurar-Restic $Config $Segredos
  if (-not (Test-Path (Join-Path $Config.PastaRestic 'config'))) {
    Executar 'restic' @('init') 'Criando o repositório de backups (primeira vez)'
  }
  Executar 'restic' @('backup', $banco, $storage, $storageR2, (Join-Path $Config.PastaStaging 'codigo.bundle'), '--tag', 'diario', '--host', $Config.NomeMaquina) `
    'Guardando a versão de hoje (criptografada)'
  Executar 'restic' @('forget', '--prune', '--tag', 'diario',
    '--keep-daily', $Config.ManterDiarios, '--keep-weekly', $Config.ManterSemanais, '--keep-monthly', $Config.ManterMensais) `
    'Aplicando a retenção (dias, semanas e meses)'

  # --- 6. Aviso ---------------------------------------------------------------------
  Avisar-Sistema $Config $Segredos @{
    status = 'sucesso'; iniciadoEm = $inicio; concluidoEm = (Agora-Iso)
    tamanhoBancoBytes = $tamanhoBanco; arquivosStorage = $qtdArquivos
  }
  Write-Host 'Backup concluído com sucesso.' -ForegroundColor Green
  $codigoSaida = 0
} catch {
  Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
  if ($Segredos) {
    Avisar-Sistema $Config $Segredos @{
      status = 'falha'; iniciadoEm = $inicio; concluidoEm = (Agora-Iso); mensagem = $_.Exception.Message
    }
  }
  $codigoSaida = 1
} finally {
  Limpar-Ambiente
  Limpar-Logs $Config
  Stop-Transcript | Out-Null
}
exit $codigoSaida
