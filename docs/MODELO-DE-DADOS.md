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

**RLS:** só o admin lê (Módulo 1).

## Segurança e usuários (Módulo 1)

### Esquema `seguranca` (não exposto pela API)

| Função                            | O que faz                                                          |
| --------------------------------- | ------------------------------------------------------------------ |
| `usuario_ativo()`                 | usuário logado com perfil ativo                                    |
| `eh_admin()`                      | usuário logado, ativo e com papel `admin`                          |
| `pode_ver_cliente(cliente_id)`    | hoje = `usuario_ativo()` (todos veem tudo, D04)                    |
| `pode_editar_cliente(cliente_id)` | hoje = `usuario_ativo()`                                           |
| `registrar_auditoria()`           | trigger genérico de auditoria (ligar em cada tabela de negócio)    |
| `origem_atual()`                  | origem da ação: `set_config('app.origem', 'ia', true)` no servidor |

`seguranca.admins_iniciais`: e-mails que entram como admin no primeiro acesso
(guilherme@uniforteseguros.com.br).

### perfis

| Coluna                   | Tipo            | Observação                                                     |
| ------------------------ | --------------- | -------------------------------------------------------------- |
| id                       | uuid            | PK, = `auth.users.id`                                          |
| nome                     | text            | 2 a 120 caracteres                                             |
| email                    | text            | único; não muda por aqui                                       |
| papel                    | `papel_usuario` | `admin` \| `corretor`                                          |
| ativo                    | boolean         | desativado = sem acesso a nada (RLS) e login bloqueado no Auth |
| criado_em, atualizado_em | timestamptz     |                                                                |

Criado pelo trigger `ao_criar_usuario_criar_perfil` (em `auth.users`). Proteções: só o admin muda
papel/situação; o admin não se desativa; sempre há pelo menos um admin ativo.
**RLS:** ativo vê todos (cada um sempre vê o próprio); admin edita qualquer um; usuário edita o
próprio nome. Sem insert e sem delete pela API.

### auditoria

| Coluna                    | Tipo            | Observação                                                                                                     |
| ------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------- |
| id                        | bigint identity | PK                                                                                                             |
| usuario_id                | uuid            | quem fez (sem FK, para nunca precisar alterar o registro)                                                      |
| acao                      | text            | insert, update, delete, visualizacao_sensivel, login, logout, convite, ativacao, desativacao, link_redefinicao |
| tabela, registro_id       | text            | o que foi afetado                                                                                              |
| dados_antes, dados_depois | jsonb           | `null` para registros privados (coluna `privado` = true ou `categoria` = 'pessoal')                            |
| origem                    | text            | web \| whatsapp \| ia \| sistema                                                                               |
| criado_em                 | timestamptz     |                                                                                                                |

Somente inserção: sem UPDATE/DELETE/TRUNCATE para nenhum papel da API e trigger que bloqueia
alterações até para o dono do banco. **RLS:** só o admin lê. Gravação pelos triggers, por
`public.registrar_acesso(acao)` (login, logout, visualização sensível) e pelo servidor (ações do
admin).

## Negócio

(Começa no Módulo 3.)
