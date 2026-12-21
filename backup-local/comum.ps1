# Funções compartilhadas pelos scripts de backup da Bússola.
# Compatível com o Windows PowerShell 5.1 (já vem no Windows) e o PowerShell 7.

$ErrorActionPreference = 'Stop'
$PastaScripts = $PSScriptRoot

function Carregar-Config {
  $arquivo = Join-Path $PastaScripts 'config.ps1'
  if (-not (Test-Path $arquivo)) {
    throw "Arquivo config.ps1 não encontrado. Copie config.exemplo.ps1 para config.ps1 e ajuste."
  }
  . $arquivo
  if ($Config.SupabaseProjectRef -like 'COLOQUE*') { throw 'Preencha o config.ps1 antes de rodar.' }
  $Config.PastaStaging = Join-Path $Config.PastaBase 'staging'
  $Config.PastaRestic = Join-Path $Config.PastaBase 'restic'
  $Config.PastaLogs = Join-Path $Config.PastaBase 'logs'
  foreach ($p in @($Config.PastaBase, $Config.PastaStaging, $Config.PastaLogs)) {
    if (-not (Test-Path $p)) { New-Item -ItemType Directory -Path $p | Out-Null }
  }
  return $Config
}

# Cofre: arquivo segredos.clixml protegido pelo Windows (DPAPI). Só o mesmo usuário,
# nesta mesma máquina, consegue abrir. Criado por configurar-segredos.ps1.
function Carregar-Segredos {
  $arquivo = Join-Path $PastaScripts 'segredos.clixml'
  if (-not (Test-Path $arquivo)) { throw 'Cofre não encontrado. Rode configurar-segredos.ps1.' }
  $cofre = Import-Clixml $arquivo
  $texto = @{}
  foreach ($chave in $cofre.Keys) {
    $texto[$chave] = $cofre[$chave].GetNetworkCredential().Password
  }
  return $texto
}

function Executar {
  # Roda um programa externo e falha se ele retornar erro.
  param([string]$Programa, [string[]]$Argumentos, [string]$Descricao)
  Write-Host "→ $Descricao"
  & $Programa @Argumentos
  if ($LASTEXITCODE -ne 0) { throw "$Descricao falhou (código $LASTEXITCODE)." }
}

function Avisar-Sistema {
  param($Config, $Segredos, [hashtable]$Dados)
  $Dados.origem = 'maquina_local'
  $Dados.maquina = $Config.NomeMaquina
  $corpo = $Dados | ConvertTo-Json -Compress
  try {
    Invoke-RestMethod -Method Post -Uri "$($Config.UrlSistema)/api/backup/heartbeat" `
      -Headers @{ Authorization = "Bearer $($Segredos.TokenHeartbeat)" } `
      -ContentType 'application/json; charset=utf-8' `
      -Body ([System.Text.Encoding]::UTF8.GetBytes($corpo)) | Out-Null
    Write-Host '→ Sistema avisado.'
  } catch {
    Write-Warning "Não foi possível avisar o sistema: $($_.Exception.Message)"
  }
}

function Agora-Iso { (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz') }

function Limpar-Logs {
  param($Config, [int]$Dias = 60)
  Get-ChildItem $Config.PastaLogs -Filter '*.log' |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Dias) } |
    Remove-Item -Force
}

function Configurar-Restic {
  param($Config, $Segredos)
  $env:RESTIC_REPOSITORY = $Config.PastaRestic
  $env:RESTIC_PASSWORD = $Segredos.SenhaRestic
}

function Limpar-Ambiente {
  foreach ($v in 'PGPASSWORD', 'RESTIC_PASSWORD', 'RCLONE_CONFIG_SUPABASE_ACCESS_KEY_ID',
    'RCLONE_CONFIG_SUPABASE_SECRET_ACCESS_KEY', 'RCLONE_CONFIG_R2_ACCESS_KEY_ID',
    'RCLONE_CONFIG_R2_SECRET_ACCESS_KEY') {
    Remove-Item "Env:$v" -ErrorAction SilentlyContinue
  }
}
