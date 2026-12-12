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

### Cadastros base (Módulo 3)

Todas com RLS: usuários ativos leem; só o admin grava. Auditoria e `atualizado_em` por trigger.

| Tabela                | Campos principais                                                                                                                               | Observações                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `seguradoras`         | nome (único, sem diferenciar maiúsculas), razao_social, cnpj (único quando preenchido), codigo_susep, site, portal_corretor, ativa, observacoes | 76 na carga inicial                             |
| `contatos_seguradora` | seguradora_id (apaga junto), nome, area (comercial, sinistro, cobranca, emissao, outro), email, telefone, whatsapp, observacoes                 |                                                 |
| `ramos`               | nome (único), grupo (automovel, patrimonial, pessoas, transportes, responsabilidade, garantia, outro), ativo                                    | 23 na carga inicial                             |
| `produtos`            | seguradora_id, ramo_id (ambos impedem exclusão), nome (opcional), ativo, observacoes                                                            | único por seguradora + ramo + nome              |
| `parceiros`           | nome, cnpj, codigo_susep, contato_nome, email, telefone, ativo, observacoes                                                                     | "Uniforte Seguros" na carga inicial             |
| `regras_comissao`     | seguradora_id e ramo_id (nulos = todas/todos), percentual_comissao, percentual_parceiro (0–100, nulos = não definido), parceiro_id, ativa       | uma regra por combinação (`nulls not distinct`) |

Função `regra_comissao_aplicavel(seguradora, ramo, produto opcional)` → percentual_comissao, percentual_parceiro,
percentual_corretores (100 − parceiro), parceiro_id (padrão Uniforte) e as regras de origem (D35).

A divisão entre corretores de cada venda fica numa tabela por apólice no Módulo 6 (D33).

### Clientes (Módulo 4)

RLS por `pode_ver_cliente()` / `pode_editar_cliente()` (hoje: todo usuário ativo). Excluir cliente: só admin.
Auditoria e `atualizado_em` por trigger.

| Tabela             | Campos principais                                                                                                                                                                                                                                                                                                                                                                                                                           | Observações                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `clientes`         | tipo (pf/pj), nome, nome_fantasia, documento (só letras e números, único quando preenchido), data_nascimento (ou fundação), profissao, cnae, rntrc, estado_civil, cnh_numero/categoria/validade, inscricao_estadual, renda_mensal, faturamento_anual, cliente_desde, email, telefone, whatsapp, endereço completo, origem, indicado_por, corretor_responsavel_id, status (prospect/ativo/inativo), observacoes, consentimento_lgpd_em/canal | só o admin troca o responsável (trigger)                        |
| `contatos_cliente` | cliente_id, nome, cargo, email, telefone, principal, observacoes                                                                                                                                                                                                                                                                                                                                                                            |                                                                 |
| `bens`             | cliente_id, tipo (veiculo/imovel/carga/equipamento/outro), descricao, placa (sem traço), dados (jsonb: chassi, renavam, marca, modelo, anos, uso, endereço, valor)                                                                                                                                                                                                                                                                          | busca por placa                                                 |
| `vinculos_cliente` | cliente_origem_id, cliente_destino_id, tipo, participacao (sócio), descricao                                                                                                                                                                                                                                                                                                                                                                | "origem <tipo> destino"; sem auto-vínculo; único por par + tipo |
| `anotacoes`        | cliente_id, autor_id, texto                                                                                                                                                                                                                                                                                                                                                                                                                 | só o autor ou o admin altera/apaga                              |

Corretores (Módulo 23, D142): `corretores` (nome, email, telefone, perfil_id opcional e único,
ativo; só admin altera) e `cliente_corretores` (cliente_id, corretor_id; quem edita o cliente
altera). `salvar_corretores_cliente()` grava a lista inteira.

Funções: `buscar_clientes()` (nome, documento, telefone, e-mail, placa; com filtros e páginas; filtro `p_corretor`),
`cliente_por_documento()` (aviso de duplicidade sem vazar dados), `rede_vinculos()` (cadeia até 4
níveis), `historico_cliente()` (auditoria sem valores), `transferir_carteira()` (só admin),
`importar_socios_receita()` (sócios da Receita → vínculos, D47).

### Documentos (Módulo 5)

| Tabela              | Campos principais                                                                                                                                                                     | Observações                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `tipos_documento`   | nome (único), tem_validade, ordem, ativo                                                                                                                                              | 20 na carga inicial; só admin edita            |
| `documentos`        | cliente_id, apolice_id/endosso_id/sinistro_id/cotacao_id (FKs nos módulos futuros), tipo_id, nome, descricao, validade, versao_atual, enviado_por, excluido_em/excluido_por (lixeira) | RLS pelo cliente; exclusão definitiva só admin |
| `documento_versoes` | documento_id, versao, caminho (único), nome_arquivo, tamanho (≤ 20 MB), mime, hash_sha256, enviado_por                                                                                | todas as versões guardadas                     |

Storage: bucket privado `documentos` (20 MB por arquivo; PDF, imagens, Word, Excel).
Funções: `registrar_documento()` (documento novo ou nova versão), `documento_por_hash()` (repetido),
`buscar_documentos()` (busca + situação: ativos, vencendo, vencidos, lixeira), `espaco_documentos()`.

### Apólices (Módulo 6)

RLS pelo cliente da apólice (`seguranca.cliente_da_apolice()`); excluir apólice só admin.

| Tabela               | Campos principais                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Observações                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `apolices`           | cliente_id, seguradora_id, ramo_id, produto_id, parceiro_id, numero_apolice (único por seguradora), numero_proposta, tipo (individual/frota/aberta_averbavel/coletiva), inicio/fim_vigencia, premio_liquido, percentual_iof, iof (= líquido × %), outros_adicionais, custo_apolice (sem uso, 0), **premio_total** (calculado), forma_pagamento, qtd_parcelas, percentual_comissao, percentual_parceiro, **comissao_total** (calculada), emitida_em, cancelada_em, apolice_anterior_id | situação: `public.situacao(apolices)`    |
| `apolice_corretores` | apolice_id, corretor_id, percentual (% da comissão total)                                                                                                                                                                                                                                                                                                                                                                                                                             | parceiro + corretores = 100              |
| `itens_apolice`      | apolice_id, bem_id, descricao, dados, ativo, incluido_endosso_id, excluido_endosso_id, substitui_item_id                                                                                                                                                                                                                                                                                                                                                                              | histórico por endosso                    |
| `coberturas`         | apolice_id, item_id (opcional), nome, lmi, franquia, premio, ativa, incluida/excluida_endosso_id, substitui_cobertura_id                                                                                                                                                                                                                                                                                                                                                              |                                          |
| `endossos`           | apolice_id, numero_endosso, tipo, data_emissao, inicio_efeito, descricao, premio_endosso (± ), iof, percentual_comissao (em branco), **comissao_endosso** (calculada), status, mudancas (jsonb), aplicado_em                                                                                                                                                                                                                                                                          | `aplicar_endosso()`                      |
| `averbacoes`         | apolice_id, competencia (1º dia do mês), qtd_embarques, importancia_segurada, premio_liquido, iof, **premio_total**, vencimento, percentual_comissao, **comissao**, status                                                                                                                                                                                                                                                                                                            | só apólice aberta; única por competência |

Funções: `salvar_apolice()` (apólice + divisão, confere 100%), `aplicar_endosso()`, `buscar_apolices()`
(nº, proposta, cliente, placa; filtros por situação, seguradora, ramo, corretor, vencimento), `historico_apolice()`.
`documentos.apolice_id` e `documentos.endosso_id` agora são chaves estrangeiras.

### Renovações e notificações (Módulo 7)

| Tabela                     | Campos principais                                                                                                                                                                                  | Observações                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `ramos.dias_renovacao`     | dias antes do vencimento em que a renovação começa                                                                                                                                                 | padrão 45; transporte e Frota 60                                                      |
| `renovacoes`               | apolice_id (única), data_vencimento, etapa (a_iniciar, em_cotacao, proposta_enviada, renovada, perdida, nao_renovar), motivo_perda, nova_apolice_id, observacoes, criada_pela_rotina, concluida_em | perdida exige motivo; nova apólice com `apolice_anterior_id` marca "renovada" sozinha |
| `renovacao_responsaveis`   | renovacao_id, corretor_id                                                                                                                                                                          | um ou mais responsáveis                                                               |
| `notificacoes`             | usuario_id, tipo, titulo (mínimo, vai para a tela bloqueada), mensagem, link, lida, canais (app/push/email), chave (evita duplicar), grupo, enviar_push_apos, push_status                          | RLS: só o dono lê e só marca como lida                                                |
| `preferencias_notificacao` | usuario_id, push_ativo, tipos_desligados, silencio_inicio/fim                                                                                                                                      | só o dono                                                                             |
| `push_inscricoes`          | usuario_id, endpoint, p256dh, auth, aparelho, ultimo_envio_em                                                                                                                                      | aparelho inválido é removido no envio                                                 |
| `rotinas_execucoes`        | rotina, iniciado/concluido_em, status, detalhes                                                                                                                                                    | só admin lê                                                                           |

Funções: `rotina_renovacoes(p_hoje)` (pg_cron 07:00), `criar_renovacao()`, `buscar_renovacoes()`,
`renovacoes_proximas(p_dias)` e `renovacao_anotar()` (M28: lista de 90 dias com histórico),
`rotina_status_clientes()` (pg_cron `bussola-status-clientes`; status ativo/inativo automático e
renovações dos próximos 90 dias),
`indicadores_renovacoes()`, `marcar_notificacoes_lidas()`, `registrar_push()`, `chave_publica_push()`,
`notificacao_teste()`, `disparar_envio_push()` (pg_cron a cada 15 min → função de borda `enviar-push`);
só para o servidor: `push_configuracao()`, `push_salvar_chaves()`, `push_preparar()`, `push_concluir()`.
Vault: `rotina_segredo` (criado pela migration), `vapid_publica`/`vapid_privada` (criadas pela função na
primeira execução) e `url_funcoes` (endereço das funções de borda do projeto, configurado por ambiente).

### Financeiro (Módulo 8)

| Tabela                 | Campos principais                                                                                                                                                                                                                                                                                                                                     | Observações                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `apolices` (novos)     | comissao_recebimento (via_uniforte/direto_seguradora), comissao_pagamento (a_vista/parcelada)                                                                                                                                                                                                                                                         |                                                    |
| `parcelas`             | apolice_id, endosso_id ou averbacao_id, numero, vencimento, valor, status (a_vencer/atrasada/paga/cancelada), data_pagamento, editada                                                                                                                                                                                                                 | prêmio do cliente; geradas sozinhas                |
| `comissoes`            | apolice_id, endosso_id/averbacao_id/parcela_id, origem, tipo (comissao/estorno), numero, competencia, valor_base, percentual, valor_bruto, percentual_parceiro, **valor_parceiro**, **valor_corretora**, recebimento, status (prevista/recebida/divergente/cancelada), valor_recebido, data_recebimento, **diferenca**, ajuste_manual, metodo_estorno | receita; negativos = estorno                       |
| `comissao_corretores`  | comissao_id, corretor_id, percentual, valor                                                                                                                                                                                                                                                                                                           | rateio pela divisão da apólice; só o sistema grava |
| `modelos_importacao`   | nome, origem (uniforte/seguradora), seguradora_id, mapeamento (colunas), linha_cabecalho                                                                                                                                                                                                                                                              |                                                    |
| `importacoes_comissao` | modelo_id, arquivo_nome, totais, desfeita_em                                                                                                                                                                                                                                                                                                          |                                                    |
| `importacao_linhas`    | importacao_id, linha, numero_apolice, numero_endosso, parcela, valor, data_pagamento, status (casada/divergente/pendente/ignorada), comissao_id                                                                                                                                                                                                       |                                                    |

Funções: `regerar_parcelas()`, `calcular_estorno()` / `registrar_estorno()`, `importar_comissoes()`,
`resolver_linha()`, `desfazer_importacao()`, `buscar_parcelas()`, `buscar_comissoes()`, `extrato_corretor()`,
`indicadores_financeiro()`, `rotina_financeiro()` (pg_cron 07:05). Gatilhos geram parcelas e comissões ao
salvar apólice, endosso emitido e averbação, e refazem o rateio quando a divisão muda.

### Faturamento (Módulo 25)

| Tabela    | Colunas principais                                                                                                                                  | Observações                                           |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `faturas` | apolice_id, competencia (dia 1), situacao (pendente/enviada/dispensada), enviada_em, enviada_por, origem (manual/email), email_assunto, observacoes | uma por apólice e competência; grava só pelas funções |

Colunas do 25.1 em `faturas`: email_link, documento_id (PDF), averbacao_id, valor, vencimento_boleto,
enviada_por_nome (quando quem mandou não é usuário, ex.: Central de Relacionamento).
`integracoes_outlook.faturas_entrada_delta_link`: leitura da caixa de entrada só para faturas.
`fatura_achar_no_email()` e `fatura_registrar()` (só a rotina) substituem `fatura_registrar_email()`.

Funções: `faturas_do_mes(competencia)` (faturas esperadas das apólices abertas/averbáveis vigentes, com a
marcação), `resumo_faturamento()`, `painel_faturamento()` (Início), `marcar_faturas()` e
`fatura_registrar_email()` (só a rotina do Outlook). `integracoes_outlook.enviados_delta_link` guarda onde
parou a leitura dos itens enviados.

### Em andamento (Módulo 26)

| Tabela                 | Colunas principais                                                                                                                                                                                          | Observações                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `andamentos`           | tipo (endosso/renovacao/cotacao/sinistro), titulo, cliente_id, apolice_id, sinistro_id, renovacao_id, referencia, situacao (aberto/encerrado), origem (manual/email), ultimo_movimento_em, encerrado_em/por | sem cliente = "A vincular"                 |
| `andamento_movimentos` | andamento_id, quando, tipo (recebido/enviado/nota/situacao), pessoa, usuario_id, resumo, id_externo                                                                                                         | só assunto/resumo, nunca o texto do e-mail |

Funções: `andamentos_listar()`, `contar_andamentos()`, `andamento_criar()`, `andamento_anotar()`,
`andamento_situacao()`, `andamento_vincular()`; `andamento_registrar_enviado()` (só a rotina do Outlook) e o
gatilho `emails_processados_andamento` (e-mails recebidos).

### E-mails automáticos (Módulo 27)

| Tabela         | Colunas principais                                                                                                          | Observações                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `emails_saida` | tipo (lembrete/resumo_diario/renovacoes_mensal), chave (única), compromisso_id, enviado_em, tentativas, destinatarios, erro | sem conteúdo; só o admin lê; some com 90 dias |

Funções: `rotina_emails()` (pg_cron `bussola-resumo-diario` 10:00 UTC e `bussola-renovacoes-mensal` dias
28–31 11:00 UTC), `emails_apolices_vencendo()`, `emails_agenda_dia()`, `emails_compromisso()` (só a chave
secreta); `rotina_lembretes_agenda()` passou a pôr o lembrete na fila de e-mails.

### Aniversários (Módulos 24 e 24.1)

| Tabela                | Colunas principais                                                                  | Observações                  |
| --------------------- | ----------------------------------------------------------------------------------- | ---------------------------- |
| `pessoas_aniversario` | nome, data_nascimento, telefone, email, relacao, cliente_id (opcional), observacoes | pessoas que não são clientes |
| `contatos_cliente`    | + data_nascimento                                                                   | aniversário dos contatos     |

`aniversariantes(inicio, fim)` devolve também origem (cliente/contato/pessoa), vinculo e cliente_id.

### Módulo 25.3 — Fila de faturas

| Tabela                       | Campos principais                                                                                                                                                                                                                                                                                                            | Observações                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `faturas_fila`               | chave (única: remetente + hora + assunto), usuario_id (caixa de onde ler), mensagem_id, pasta (entrada/enviados), assunto, remetente, remetente_nome, enviado_em, email_link, situacao (pendente, processando, identificada, sem_apolice, erro, dispensada), tentativas, proxima_tentativa_em, ultimo_erro, faturas_marcadas | RLS: usuários ativos leem; gravação só pela chave secreta; retenção 180 dias |
| `integracoes_outlook` (novo) | faturas_varredura_em                                                                                                                                                                                                                                                                                                         | última varredura diária da caixa                                             |

Funções: `fatura_fila_enfileirar()`, `fatura_fila_proximos()`, `fatura_fila_concluir()` (só a rotina),
`faturas_nao_identificadas(p_mes)`, `faturas_fila_aguardando()`, `fatura_fila_dispensar()`,
`rotina_faturas_fila()` (pg_cron `bussola-faturas-fila`, a cada 5 min).

### Módulo 15.1 — Jarvis com IA

| Tabela      | Campos principais                                                                 | Observações                                                              |
| ----------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `ia_config` | ligada, modelo (claude-sonnet-5-5 / claude-haiku-5-5), cotacao_dolar              | uma linha; usuários leem; admin altera por `ia_salvar_config()`          |
| `ia_uso`    | usuario_id, criado_em, modelo, tokens_entrada, tokens_saida, custo_usd, custo_brl | sem texto de perguntas/respostas; admin lê tudo, cada um o seu; 13 meses |

Funções: `ia_registrar_uso()`, `ia_gasto_mes()`, `ia_resumo_mes()` (admin), `ia_salvar_config()` (admin).

### Módulo 31 — Telefones úteis

| Tabela            | Campos principais                                                | Observações                                                                                                 |
| ----------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `telefones_uteis` | seguradora_id (vazio = Uniforte), nome, descricao, numero, ordem | todos leem; telefone de seguradora só o admin grava; telefone da Uniforte qualquer usuário ativo; auditoria |
