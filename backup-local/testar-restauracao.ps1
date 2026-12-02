# Teste de restauração semanal (domingo de madrugada pela tarefa agendada).
#
# Prova que o backup FUNCIONA, e não só que existe:
# 1. Recupera a versão mais recente do restic para uma pasta temporária.
# 2. Restaura o banco num PostgreSQL local (banco "bussola_teste").
# 3. Confere se a quantidade de linhas de cada tabela bate com a do dia do backup.
# 4. Verifica a integridade de uma amostra dos dados do restic.
# 5. Avisa o sistema com "restauração testada".

. (Join-Path $PSScriptRoot 'comum.ps1')

$Config = Carregar-Config
$log = Join-Path $Config.PastaLogs ("teste-restauracao-{0:yyyy-MM-dd_HHmm}.log" -f (Get-Date))
Start-Transcript -Path $log | Out-Null
$inicio = Agora-Iso
$Segredos = $null
$temp = Join-Path $env:TEMP ("bussola-teste-" + [guid]::NewGuid().ToString('N'))

try {
  $Segredos = Carregar-Segredos
  $pg = $Config.PastaPostgres
  Configurar-Restic $Config $Segredos

  # --- 1. Recuperar a última versão -------------------------------------------------
  # O restic guarda caminhos do Windows como /D/pasta/...; recuperamos só a pasta do banco.
  $pastaBanco = Join-Path $Config.PastaStaging 'banco'
  $caminhoRestic = '/' + $pastaBanco.Substring(0, 1) + ($pastaBanco.Substring(2) -replace '\\', '/')
  Executar 'restic' @('restore', "latest:$caminhoRestic", '--tag', 'diario', '--target', $temp) `
    'Recuperando a versão mais recente do banco'
  $dump = Get-ChildItem $temp -Recurse -Filter 'public.dump' | Select-Object -First 1
  $contagens = Get-ChildItem $temp -Recurse -Filter 'contagens.csv' | Select-Object -First 1
  if (-not $dump -or -not $contagens) { throw 'Arquivos do banco não encontrados na versão recuperada.' }

  # --- 2. Restaurar num banco local de teste ------------------------------------------
  $env:PGPASSWORD = $Segredos.SenhaPostgresLocal
  Remove-Item Env:PGSSLMODE -ErrorAction SilentlyContinue
  $local = @('-h', 'localhost', '-p', $Config.PostgresLocalPorta, '-U', 'postgres')

  Executar "$pg\psql.exe" ($local + @('-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
      '-c', 'drop database if exists bussola_teste with (force)', '-c', 'create database bussola_teste')) `
    'Recriando o banco de teste'

  # O Supabase tem papéis e funções próprias (auth.uid() etc.) que as políticas RLS usam.
  # Criamos versões vazias para a estrutura restaurar sem erro.
  $preparo = @"
do `$`$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end `$`$;
create schema if not exists auth;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create or replace function auth.uid() returns uuid language sql stable as 'select null::uuid';
create or replace function auth.role() returns text language sql stable as 'select null::text';
create or replace function auth.jwt() returns jsonb language sql stable as 'select ''{}''::jsonb';
create table if not exists auth.users (id uuid primary key);
"@
  Executar "$pg\psql.exe" ($local + @('-d', 'bussola_teste', '-v', 'ON_ERROR_STOP=1', '-c', $preparo)) `
    'Preparando papéis e funções do Supabase'

  Write-Host '→ Restaurando a estrutura e os dados'
  # pg_restore escreve avisos na saída de erro; no PowerShell 5.1 isso não pode interromper o script.
  $ErrorActionPreference = 'Continue'
  $saidaRestore = & "$pg\pg_restore.exe" @($local + @('-d', 'bussola_teste', '--no-owner', '--no-privileges', $dump.FullName)) 2>&1
  $ErrorActionPreference = 'Stop'
  $saidaRestore | ForEach-Object { Write-Host "$_" }
  $avisos = @($saidaRestore | Where-Object { "$_" -match 'error' }).Count
  if ($avisos -gt 0) { Write-Warning "pg_restore reportou $avisos aviso(s) de erro; a contagem abaixo decide." }

  # --- 3. Conferir as contagens -------------------------------------------------------
  $divergencias = @()
  foreach ($linha in (Import-Csv $contagens.FullName)) {
    $sql = 'select count(*) from public."{0}"' -f ($linha.table_name -replace '"', '""')
    $restaurado = & "$pg\psql.exe" @($local + @('-d', 'bussola_teste', '-At', '-c', $sql))
    if ($LASTEXITCODE -ne 0 -or [int64]$restaurado -ne [int64]$linha.linhas) {
      $divergencias += "$($linha.table_name): backup=$($linha.linhas) restaurado=$restaurado"
    }
  }
  if ($divergencias.Count -gt 0) {
    throw "Contagens divergentes: $($divergencias -join '; ')"
  }
  Write-Host "→ Todas as $(@(Import-Csv $contagens.FullName).Count) tabelas conferidas."

  # --- 4. Integridade do restic -------------------------------------------------------
  Executar 'restic' @('check', '--read-data-subset=5%') 'Verificando a integridade dos backups (amostra de 5%)'

  # --- 5. Aviso -----------------------------------------------------------------------
  Avisar-Sistema $Config $Segredos @{
    status = 'sucesso'; iniciadoEm = $inicio; concluidoEm = (Agora-Iso)
    restauracaoTestada = $true; tamanhoBancoBytes = $dump.Length
  }
  Write-Host 'Teste de restauração concluído com sucesso.' -ForegroundColor Green
  $codigoSaida = 0
} catch {
  Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
  if ($Segredos) {
    Avisar-Sistema $Config $Segredos @{
      status = 'falha'; iniciadoEm = $inicio; concluidoEm = (Agora-Iso)
      restauracaoTestada = $true; mensagem = "Teste de restauração: $($_.Exception.Message)"
    }
  }
  $codigoSaida = 1
} finally {
  if (Test-Path $temp) { Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue }
  Limpar-Ambiente
  Stop-Transcript | Out-Null
}
exit $codigoSaida
