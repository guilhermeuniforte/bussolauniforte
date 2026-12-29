# Configuração da máquina de backup da Bússola (SEM segredos).
# Copie este arquivo para config.ps1 na mesma pasta e ajuste os valores.
# Os segredos (senhas e chaves) ficam no cofre criado por configurar-segredos.ps1.

$Config = @{
  # Pasta onde ficam os backups (de preferência um disco separado do Windows).
  PastaBase           = 'D:\BussolaBackup'

  # Nome desta máquina no painel do admin.
  NomeMaquina         = $env:COMPUTERNAME

  # Sistema em produção (recebe o aviso de cada backup).
  UrlSistema          = 'https://bussola-prod.guilhermeuniforte.workers.dev'

  # Supabase de produção (Project Settings > General > Project ID).
  SupabaseProjectRef  = 'COLOQUE-O-PROJECT-ID'

  # Conexão do pooler em modo sessão (Supabase > Connect > Session pooler).
  # Exemplo de host: aws-0-sa-east-1.pooler.supabase.com
  BancoHost           = 'COLOQUE-O-HOST-DO-POOLER'
  BancoPorta          = 5432
  BancoUsuario        = 'postgres.COLOQUE-O-PROJECT-ID'
  BancoNome           = 'postgres'

  # Storage via protocolo S3 (Supabase > Storage > Settings > S3 Connection).
  StorageEndpoint     = 'https://COLOQUE-O-PROJECT-ID.supabase.co/storage/v1/s3'
  StorageRegiao       = 'sa-east-1'

  # Cloudflare R2 (Módulo 47): arquivos novos. Deixe em branco enquanto não usar.
  R2Endpoint          = 'https://COLOQUE-O-ACCOUNT-ID.r2.cloudflarestorage.com'
  R2Bucket            = 'bussola-prod'

  # Repositório do código no GitHub (somente leitura).
  RepositorioGit      = 'https://github.com/COLOQUE-O-DONO/COLOQUE-O-REPOSITORIO.git'

  # PostgreSQL instalado nesta máquina (usado no teste de restauração).
  PastaPostgres       = 'C:\Program Files\PostgreSQL\17\bin'
  PostgresLocalPorta  = 5432

  # Retenção das versões (restic).
  ManterDiarios       = 7
  ManterSemanais      = 4
  ManterMensais       = 12

  # Horários das tarefas agendadas.
  HoraBackupDiario    = '02:30'
  HoraTesteSemanal    = '05:00'   # aos domingos
}
