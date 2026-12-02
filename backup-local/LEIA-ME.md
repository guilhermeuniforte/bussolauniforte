# Máquina de backup da Bússola (Windows)

Scripts da máquina local que fica ligada 24 h e guarda um backup diário de todo o sistema.
O guia completo (hardware, instalação, segredos, recuperação) está em [`docs/BACKUP.md`](../docs/BACKUP.md).

| Arquivo                   | Função                                                                |
| ------------------------- | --------------------------------------------------------------------- |
| `config.exemplo.ps1`      | modelo de configuração; copie para `config.ps1` (sem segredos)        |
| `configurar-segredos.ps1` | cria o cofre `segredos.clixml`, protegido pelo Windows                |
| `instalar.ps1`            | instala as ferramentas e cria as tarefas agendadas (rodar como admin) |
| `backup-diario.ps1`       | backup diário: banco, usuários, Storage (incremental) e código        |
| `testar-restauracao.ps1`  | teste semanal: restaura num banco local e confere as contagens        |
| `comum.ps1`               | funções compartilhadas                                                |

`config.ps1` e `segredos.clixml` nunca vão para o GitHub.
