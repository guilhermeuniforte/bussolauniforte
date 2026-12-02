# Instalação da máquina de backup da Bússola.
# Rode no PowerShell COMO ADMINISTRADOR, logado com o usuário que vai executar os backups.
#
# O que faz:
# 1. Instala as ferramentas (PostgreSQL 17, restic, rclone, Git) pelo winget, se faltarem.
# 2. Impede que a máquina durma ou hiberne na tomada.
# 3. Cria duas tarefas agendadas: backup diário e teste de restauração aos domingos.

. (Join-Path $PSScriptRoot 'comum.ps1')

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Abra o PowerShell como administrador para instalar.'
}
$Config = Carregar-Config

# --- 1. Ferramentas -------------------------------------------------------------------
$ferramentas = @(
  @{ Nome = 'PostgreSQL 17'; Teste = { Test-Path "$($Config.PastaPostgres)\pg_dump.exe" }; Winget = 'PostgreSQL.PostgreSQL.17' },
  @{ Nome = 'restic'; Teste = { Get-Command restic -ErrorAction SilentlyContinue }; Winget = 'restic.restic' },
  @{ Nome = 'rclone'; Teste = { Get-Command rclone -ErrorAction SilentlyContinue }; Winget = 'Rclone.Rclone' },
  @{ Nome = 'Git'; Teste = { Get-Command git -ErrorAction SilentlyContinue }; Winget = 'Git.Git' }
)
foreach ($f in $ferramentas) {
  if (& $f.Teste) { Write-Host "✓ $($f.Nome) já instalado"; continue }
  Write-Host "→ Instalando $($f.Nome)..."
  winget install --id $f.Winget --exact --silent --accept-package-agreements --accept-source-agreements
  if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar $($f.Nome). Instale manualmente e rode de novo." }
}
Write-Host 'Se alguma ferramenta foi instalada agora, feche e abra o PowerShell antes de testar o backup.' -ForegroundColor Yellow

# --- 2. Energia: nunca dormir na tomada ---------------------------------------------------
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
Write-Host '✓ Suspensão e hibernação desligadas na tomada'

# --- 3. Tarefas agendadas -------------------------------------------------------------------
$cred = Get-Credential -UserName "$env:USERDOMAIN\$env:USERNAME" `
  -Message 'Senha do Windows deste usuário (para as tarefas rodarem mesmo sem ninguém logado)'
$senha = $cred.GetNetworkCredential().Password
$ps = (Get-Command powershell.exe).Source

$ajustes = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -RestartCount 3 `
  -RestartInterval (New-TimeSpan -Minutes 15) -ExecutionTimeLimit (New-TimeSpan -Hours 3) `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

$tarefas = @(
  @{
    Nome    = 'Bussola - Backup diario'
    Script  = 'backup-diario.ps1'
    Gatilho = New-ScheduledTaskTrigger -Daily -At $Config.HoraBackupDiario
  },
  @{
    Nome    = 'Bussola - Teste de restauracao'
    Script  = 'testar-restauracao.ps1'
    Gatilho = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At $Config.HoraTesteSemanal
  }
)
foreach ($t in $tarefas) {
  $acao = New-ScheduledTaskAction -Execute $ps `
    -Argument ("-NoProfile -ExecutionPolicy Bypass -File `"{0}`"" -f (Join-Path $PSScriptRoot $t.Script))
  Register-ScheduledTask -TaskName $t.Nome -Action $acao -Trigger $t.Gatilho -Settings $ajustes `
    -User $cred.UserName -Password $senha -RunLevel Limited -Force | Out-Null
  Write-Host "✓ Tarefa criada: $($t.Nome)"
}

Write-Host ''
Write-Host 'Instalação concluída. Próximos passos:' -ForegroundColor Green
Write-Host '  1. Se ainda não fez: .\configurar-segredos.ps1'
Write-Host '  2. Teste agora: Start-ScheduledTask "Bussola - Backup diario"'
Write-Host "  3. Confira o log em $($Config.PastaLogs) e o último backup no painel do admin."
