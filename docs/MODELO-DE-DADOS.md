# Modelo de dados

Atualizado a cada módulo. Toda tabela tem RLS ativado e políticas escritas.

## Infraestrutura

### backups_execucoes (Módulo 0)

Registro de cada backup (máquina local diária e GitHub semanal), gravado pela rota
`POST /api/backup/heartbeat` com a chave secreta.

| Coluna                    | Tipo            | Observação                                              |
| ------------------------- | --------------- | ------------------------------------------------------- |
| id                        | bigint identity | PK                                                      |
| origem                    | text            | `maquina_local` \| `github_semanal`                     |
| maquina                   | text            | nome do computador                                      |
| status                    | text            | `sucesso` \| `falha`                                    |
| iniciado_em, concluido_em | timestamptz     |                                                         |
| tamanho_banco_bytes       | bigint          | tamanho do dump                                         |
| arquivos_storage          | integer         | arquivos copiados no Storage                            |
| restauracao_testada       | boolean         | `true` quando a execução incluiu o teste de restauração |
| mensagem                  | text            | detalhe do erro, se houver                              |
| criado_em                 | timestamptz     |                                                         |

**RLS:** leitura bloqueada para usuários até o Módulo 1, quando passa a "somente admin lê".

## Negócio

(Começa no Módulo 1.)
