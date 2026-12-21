# Cria (ou atualiza) o cofre de segredos da máquina de backup.
# Rode logado com o MESMO usuário do Windows que vai executar as tarefas agendadas.
# Nada é digitado no chat: os valores vêm do painel do Supabase, do GitHub e da Vercel.

. (Join-Path $PSScriptRoot 'comum.ps1')

$itens = [ordered]@{
  SenhaBanco         = 'Senha do banco de PRODUÇÃO (Supabase > Project Settings > Database)'
  StorageAccessKey   = 'Access key ID do S3 do Storage (Supabase > Storage > S3 Access Keys)'
  StorageSecretKey   = 'Secret access key do S3 do Storage'
  R2AccessKey        = 'Access key ID do token SÓ DE LEITURA do R2 (Cloudflare > R2 > Manage API tokens); em branco se ainda não usa o R2'
  R2SecretKey        = 'Secret access key do token de leitura do R2'
  TokenGitHub        = 'Token do GitHub só de leitura do repositório (fine-grained, Contents: Read)'
  TokenHeartbeat     = 'BACKUP_HEARTBEAT_TOKEN (o mesmo cadastrado na Vercel)'
  SenhaRestic        = 'Senha dos backups (crie uma forte e GUARDE uma cópia fora desta máquina)'
  SenhaPostgresLocal = 'Senha do usuário postgres do PostgreSQL instalado nesta máquina'
}

$arquivo = Join-Path $PSScriptRoot 'segredos.clixml'
$cofre = @{}
if (Test-Path $arquivo) { $cofre = Import-Clixml $arquivo }

Write-Host 'Cofre de segredos da Bússola. Deixe em branco para manter o valor atual.' -ForegroundColor Cyan
foreach ($chave in $itens.Keys) {
  $valor = Read-Host -AsSecureString $itens[$chave]
  if ($valor.Length -gt 0) {
    $cofre[$chave] = New-Object System.Management.Automation.PSCredential($chave, $valor)
  } elseif (-not $cofre.ContainsKey($chave)) {
    Write-Warning "$chave ficou vazio."
  }
}

$cofre | Export-Clixml -Path $arquivo
# Só o usuário atual pode ler o arquivo.
icacls $arquivo /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
Write-Host "Cofre salvo em $arquivo" -ForegroundColor Green
