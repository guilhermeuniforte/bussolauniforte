# Progresso

Ordem de execução (a numeração dos módulos não muda). Um módulo só começa com o anterior aprovado.

Legenda: ✅ concluído · 🔨 em andamento · ⏳ a fazer · ⛔ fora do escopo

## Fase 1 — Fundação

| Módulo | Nome                                  | Status | Observações            |
| ------ | ------------------------------------- | ------ | ---------------------- |
| 0      | Fundação do projeto                   | ✅     | Aprovado em 02/12/2026 |
| 1      | Banco, login e permissões             | ✅     | Aprovado em 02/12/2026 |
| 2      | Layout, navegação e identidade visual | ✅     | Aprovado em 02/12/2026 |
| 3      | Cadastros base                        | ✅     | Aprovado em 02/12/2026 |

## Fase 2 — Versão enxuta em uso real

| Módulo | Nome                                      | Status | Observações                                                   |
| ------ | ----------------------------------------- | ------ | ------------------------------------------------------------- |
| 4      | Clientes                                  | ✅     | Aprovado em 03/12/2026                                        |
| 5      | Central de documentos                     | ✅     | Aprovado em 03/12/2026                                        |
| 6      | Apólices e endossos                       | ✅     | Aprovado em 03/12/2026                                        |
| 7      | Renovações e alertas                      | ✅     | Aprovado em 04/12/2026                                        |
| 8      | Financeiro: parcelas, faturas e comissões | ✅     | **Portão: uso real.** Ativar a máquina de backup local antes  |
| 16     | Migração de dados                         | ⛔     | Bússola antiga fora (D03); planilha da Uniforte no M21 (D129) |

## Fase 3 — Comercial, operação e integrações

| Módulo | Nome                                                   | Status | Observações                                                    |
| ------ | ------------------------------------------------------ | ------ | -------------------------------------------------------------- |
| 9      | Comercial: cotações, oportunidades e funil             | ✅     | Aprovado em 04/12/2026                                         |
| 20     | Linha financeira: consórcios, crédito e financiamentos | ✅     | Aprovado em 04/12/2026                                         |
| 10     | Tarefas, agenda e reuniões                             | ✅     | Aprovado em 06/12/2026                                         |
| 11     | Sinistros                                              | ✅     | Aprovado em 06/12/2026                                         |
| 12     | Dashboard, metas e relatórios                          | ✅     | Aprovado em 07/12/2026; inclui Modo TV                         |
| 13     | Integração com o Outlook                               | ✅     | Aprovado em 07/12/2026; calendário e leitura de e-mails (13.1) |
| 21     | Importação da planilha da Uniforte                     | ✅     | Aprovado em 07/12/2026                                         |
| 14     | WhatsApp                                               | ⛔     | Fora do escopo inicial                                         |

## Fase 4 — Inteligência e conteúdo

| Módulo | Nome                                | Status | Observações                                    |
| ------ | ----------------------------------- | ------ | ---------------------------------------------- |
| 15     | Assistente (Jarvis)                 | ✅     | Aprovado em 07/12/2026; modo gratuito          |
| 18     | Marketing e redes sociais           | ⛔     | Removido do plano (D83)                        |
| 19     | Estúdio de conteúdo                 | ⛔     | Removido do plano (D83)                        |
| 17     | Segurança, testes finais e produção | ✅     | Aprovado em 07/12/2026; repetir a cada 6 meses |

## Histórico

- **02/12/2026 — Módulo 0:** projeto Next.js 16 criado; ESLint, Prettier, Vitest e Playwright
  (3 tamanhos de tela) configurados; Supabase CLI com cadastro público desligado; adaptadores de
  storage, e-mail, IA e transcrição (só interfaces); rotas `/api/saude` e `/api/backup/heartbeat`;
  migration da tabela `backups_execucoes`; GitHub Actions (CI, manter-ativo, backup semanal);
  scripts da máquina de backup Windows; página "Bússola — em construção".
- **02/12/2026 — Módulo 0:** projetos Supabase `bussola-v2-homolog` e `bussola-v2-prod` criados
  (sa-east-1, Free); migration `monitoramento_backup` aplicada na homologação; advisors de
  segurança sem alertas. Produção recebe a migration após a aprovação do módulo.
- **02/12/2026 — Módulo 0 aprovado:** Vercel `bussolauniforte` (Hobby) ligada ao GitHub; produção em
  bussolauniforte.vercel.app; variáveis por ambiente (Production → `bussola-v2-prod`, Preview →
  `bussola-v2-homolog`); migration `monitoramento_backup` aplicada na produção; advisors sem alertas.
- **02/12/2026 — Módulo 1:** tabelas `perfis` e `auditoria` (somente inserção), funções
  `seguranca.*`, trigger de criação de perfil, proteções de papel/situação; login, definir senha por
  link, esqueci a senha, proxy de rotas; tela de usuários do admin (convite e redefinição por link,
  ativar/desativar com bloqueio no Auth); 24 testes pgTAP passando na homologação; job de banco no CI.
- **02/12/2026 — Módulo 1 aprovado:** testado na homologação (convite, definir senha, bloqueio do
  corretor na área do admin, desativação com queda da sessão, link de senha); auditoria conferida;
  migration `login_permissoes` aplicada na produção.
- **02/12/2026 — Módulo 2:** casca responsiva (menu lateral recolhível, barra inferior no celular,
  busca Ctrl+K, notificações, menu do usuário), temas claro/escuro/automático salvos no perfil sem
  piscar, Meu perfil, Configurações, logo oficial, componentes padrão (tabela de dados com CSV e
  cartões no celular, máscaras e validações BR com CNPJ alfanumérico, abas, linha do tempo, estados,
  confirmação, toasts, cartões de indicador), PWA (manifest, ícones, service worker com push
  preparado, /offline, /instalar) e vitrine /design. 44 testes de unidade e 33 de tela.
- **02/12/2026 — Módulo 2 aprovado:** migration `tema_perfil` aplicada na produção; texto branco no
  botão laranja mantido (D32).
- **02/12/2026 — Módulo 3:** cadastros de seguradoras (com contatos), ramos, produtos, parceiros e
  regras de comissão; carga das 76 seguradoras, 23 ramos e Uniforte; função
  `regra_comissao_aplicavel` (regra mais específica por percentual); simulador com vários corretores
  por venda; produtos com vários ramos e regra por produto (D38); edição só para o admin; item
  "Cadastros" no menu. 25 testes pgTAP, 53 de unidade e 36 de tela. Migrations `cadastros_base`,
  `comissao_sem_corretor_na_regra` e `produtos_varios_ramos` só na homologação.
- **02/12/2026 — Módulo 3 aprovado:** migrations `cadastros_base`, `comissao_sem_corretor_na_regra`
  e `produtos_varios_ramos` aplicadas na produção.
- **03/12/2026 — Módulo 4:** clientes PF/PJ com campos extras (estado civil, CNH, IE, renda,
  faturamento, cliente desde), contatos, bens (busca por placa), rede de vínculos societários e
  familiares até 4 níveis, anotações e histórico sem valores; CNPJ/CEP pela BrasilAPI com quadro
  societário; aviso de duplicidade; transferência de carteira e exclusão só do admin; clientes na
  busca Ctrl+K; abas Contatos e Endereços (vários por cliente); sócios da Receita viram vínculos. 25
  testes pgTAP, 72 de unidade e 39 de tela. Migrations `clientes` e `enderecos_socios` só na homologação.
- **03/12/2026 — Módulo 4 aprovado:** migrations `clientes` e `enderecos_socios` aplicadas na produção.
- **03/12/2026 — Módulo 5:** central de documentos com envio por arrastar e soltar (direto para o
  bucket privado), visualizador de PDF e imagem, versões, aviso de arquivo repetido, links
  temporários para o cliente, lixeira de 30 dias com limpeza diária, aviso de vencimentos na tela
  inicial, tela Documentos com busca e filtros (sem prazo de guarda, a pedido), aba Documentos na ficha e tipos editáveis em
  Cadastros. 18 testes pgTAP, 81 de unidade e 45 de tela. Migrations `documentos` e
  `buscar_documentos` só na homologação.
- **03/12/2026 — Módulo 5 aprovado:** migrations `documentos` e `buscar_documentos` aplicadas na produção
  (bucket privado `documentos` criado).
- **03/12/2026 — Módulo 6:** apólices com cadastro em etapas (cliente → seguro → valores e comissão),
  divisão da comissão entre Uniforte e corretores (60/40 por padrão), prêmio e comissão separados e
  calculados pelo banco, situação automática, itens e coberturas, endossos que aplicam as mudanças
  guardando o histórico, averbações mensais das apólices abertas, renovação com cópia dos itens,
  documentos da apólice, aba Apólices na ficha do cliente e busca no Ctrl+K. 18 testes pgTAP, 92 de
  unidade e 48 de tela. Migration `apolices` só na homologação.
- **03/12/2026 — Módulo 6 (ajuste):** IOF informado em % (padrão 7,38%, valor calculado sobre o prêmio
  líquido) e campo único "Outros adicionais" no lugar de fracionamento e custo de apólice
  (migration `apolices_iof_adicionais`).
- **03/12/2026 — Módulo 6 aprovado:** migrations `apolices` e `apolices_iof_adicionais` aplicadas na
  produção, com as versões alinhadas ao repositório.
- **04/12/2026 — Módulo 7:** renovações (prazo por ramo, quadro por etapa com arrastar e lista, filtros
  por mês/corretor/seguradora/ramo, indicadores do mês, vários responsáveis, motivo de perda, "Renovar"
  ligando a nova apólice), rotina diária no pg_cron (idempotente, com registro), sino com contador,
  central de notificações, "Minhas notificações" (liga/desliga, tipos, silêncio, teste, aparelhos) e
  Web Push pela função de borda `enviar-push`. 24 testes pgTAP, 103 de unidade e 54 de tela.
  Migration `renovacoes_notificacoes` e função `enviar-push` só na homologação.
- **04/12/2026 — Módulo 7 aprovado:** migration `renovacoes_notificacoes` aplicada na produção (versão
  alinhada), função de borda `enviar-push` publicada, `url_funcoes` configurado no Vault e chaves VAPID
  criadas; agendamentos do pg_cron ativos (07:00 rotina, 15 em 15 min envio).
- **04/12/2026 — Módulo 8:** parcelas do cliente (geradas pela apólice, endosso e averbação; baixa em
  lote; atraso com aviso), comissões previstas × recebidas com rateio por corretor, à vista ou
  parcelada, via Uniforte ou direto da seguradora, ajuste manual registrado, estorno em 3 métodos,
  conferência de extrato/Mapa por planilha (XLSX/CSV, modelos salvos, revisão manual, desfazer),
  telas Financeiro (visão geral, parcelas, comissões, conferência, extrato por corretor), aba "Parcelas
  e comissões" na apólice e "Financeiro" no cliente. 24 testes pgTAP, 110 de unidade e 57 de tela.
  Migrations `financeiro` e `financeiro_salvar_apolice` só na homologação. Pendente para o uso real:
  testar com extrato e Mapa de Comissão reais e ligar a máquina de backup local.
- **04/12/2026 — Módulo 8 aprovado:** migrations `financeiro` e `financeiro_salvar_apolice` aplicadas na
  produção (versões alinhadas); rotina do financeiro agendada às 07:05. Antes de substituir a planilha:
  conferir com extrato e Mapa reais e ligar a máquina de backup local.
- **04/12/2026 — Módulo 9:** funil comercial (quadro com arrastar e lista; filtros por corretor, ramo e
  tipo; renovações do Módulo 7 aparecem no funil), oportunidades com prospect, cotações por seguradora
  (PDF anexado, escolhida, comparativo para o cliente sem comissão), ganhar → apólice pré-preenchida,
  venda cruzada por regras editáveis, follow-up com avisos (rotina 07:10), indicadores (conversão por
  etapa, por corretor e ramo, motivos de perda) e aba "Comercial" na ficha do cliente. Cotações também
  na ficha da renovação. Migration `comercial` só na homologação.
- **04/12/2026 — Módulo 9 aprovado:** migration `comercial` aplicada na produção (versão alinhada);
  rotina comercial agendada às 07:10.
- **04/12/2026 — Módulo 20:** linha financeira (Crédito e consórcio): instituições e produtos cadastrados
  pelos usuários, operações (consórcio, crédito com garantia de imóvel/veículo, financiamentos) com
  etapas, simulador de parcela, garantia ligada aos bens do cliente, documentos da operação, comissão
  sobre a carta ou sobre o liberado (em N meses, dividida entre Uniforte e corretores), recebimento e
  ajuste, inclusão no extrato do corretor e aba na ficha do cliente. Migrations `linha_financeira` e
  `linha_financeira_divisao` só na homologação.
- **04/12/2026 — Ajuste:** avisos do comercial (follow-up e validade de cotação) passam para as 06:10,
  no sino e no celular (migration `avisos_comercial_0610`).
- **04/12/2026 — Módulo 20 aprovado:** migrations `linha_financeira`, `linha_financeira_divisao` e
  `avisos_comercial_0610` aplicadas na produção (versões alinhadas); avisos do comercial às 06:10.
- **06/12/2026 — Módulo 10:** tarefas (minhas, que eu pedi, todas; agrupadas por prazo; recorrência;
  aviso a quem recebe; resumo diário 06:10), agenda semanal de todos com compromissos particulares
  visíveis só ao dono ("Ocupado" para os outros), participantes, lembretes a cada 5 minutos, pauta,
  ata e encaminhamentos da reunião, aba "Tarefas" na ficha do cliente. Avisos de parcelas, cotações e
  tarefas liberados nas preferências de notificação. Migration `tarefas_agenda` só na homologação.
- **06/12/2026 — Módulo 10 aprovado:** migration `tarefas_agenda` aplicada na produção (versão
  alinhada); rotinas de tarefas (06:10) e lembretes da agenda (a cada 5 min) agendadas.
- **06/12/2026 — Módulo 11:** sinistros com etapas (do aviso à indenização, negado com motivo,
  encerrado), checklist de documentos copiado do tipo (lista padrão de 11 tipos, editável em Tipos e
  checklist), arquivos ligados aos itens, andamentos, valores (prejuízo, franquia, indenização),
  indicadores, aviso de sinistro parado há 7 dias (06:10), abas "Sinistros" na ficha do cliente e da
  apólice, registro de acesso (LGPD). Migration `sinistros` só na homologação.
- **06/12/2026 — Módulo 11 aprovado:** migration `sinistros` aplicada na produção (versão alinhada);
  rotina de sinistros parados (06:10) agendada.
- **07/12/2026 — Módulo 12:** metas para qualquer pessoa ou para a equipe (quem definiu fica
  registrado e o dono é avisado), realizado calculado a partir do sistema ou lançado à mão, ritmo e
  projeção, aviso de meta atingida (06:10); Início com o resumo do dia; Relatórios de produção,
  carteira e comissões com download em planilha; Modo TV em `/tv`. Migrations `metas` e
  `painel_relatorios` só na homologação.
- **07/12/2026 — Módulo 12 aprovado:** migrations `metas` e `painel_relatorios` aplicadas na
  produção (versões alinhadas); rotina de metas atingidas (06:10) agendada.
- **07/12/2026 — Módulo 13:** integração com o calendário do Outlook (login de cada usuário,
  token no Vault, sincronização nos dois sentidos a cada 15 min, depois de salvar e pelo botão,
  particulares como "Ocupado"), tela Configurações → Integrações. Migration `outlook` só na
  homologação.
- **07/12/2026 — Módulo 13 aprovado:** migration `outlook` aplicada na produção (versão alinhada);
  rotina a cada 15 min agendada; `url_app` no Vault de produção. Aplicativo "Bussola" no Entra ID
  com permissões delegadas e consentimento do administrador; segredo vence em 24 meses (12/2028).
- **07/12/2026 — Módulo 15:** Jarvis no modo gratuito (comandos em português por regras, sem IA):
  consultas, buscas, tarefas e compromissos com confirmação, abrir telas, voz pelo navegador, Ctrl+J
  e "Perguntar ao Jarvis" na busca; Treinar o Jarvis (atalhos e frases não entendidas, 60 dias).
  Migration `jarvis` só na homologação.
- **07/12/2026 — Módulo 15 aprovado:** migration `jarvis` aplicada na produção (versão alinhada);
  limpeza diária das frases não entendidas (60 dias) agendada.
- **07/12/2026 — Módulo 17:** revisão de segurança (RLS, funções, segredos, bucket, cabeçalhos),
  retenção da auditoria (LGPD), 55 índices em chaves estrangeiras, invariantes de segurança no CI,
  acessibilidade das telas públicas, `docs/SEGURANCA.md` com o checklist semestral. Migration
  `seguranca_final` só na homologação.
- **07/12/2026 — Módulo 17 aprovado:** migration `seguranca_final` aplicada na produção (versão
  alinhada); retenção da auditoria agendada (06:30). Cor dos botões e prazo do link mantidos (D123).
  **Plano de módulos concluído.** Próxima revisão de segurança: 06/2027 (`docs/SEGURANCA.md`).
- **07/12/2026 — Módulo 13.1:** leitura dos e-mails do Outlook por regras (sem IA): ações automáticas
  (emissão, endosso, sinistro, PDFs nos documentos), "Precisa de você", Desfazer, relatório às 18h,
  regras por seguradora (Cadastros → Leitura de e-mails), domínios de e-mail na seguradora.
  Migration `emails` só na homologação.
- **07/12/2026 — Módulo 13.1 aprovado:** migration `emails` aplicada na produção (versão alinhada);
  relatório dos e-mails agendado (18h). A leitura liga sozinha para quem já conectou o Outlook.
- **07/12/2026 — Primeira carga:** 6 apólices e 1 consórcio do Guilherme importados por script na
  produção (D129), com as correções pedidas (CEP, e-mail do Luiz, parte da Ana Paula para a Uniforte).
- **07/12/2026 — Módulo 21:** tela Configurações → Importar planilha (leitura no navegador,
  conferência com de-para guardado, avisos, gravação em blocos com tudo ou nada, histórico com
  Desfazer). Migration `importacao` só na homologação.
- **07/12/2026 — Módulo 21 aprovado:** migration `importacao` aplicada na produção (versão
  alinhada). A pedido do Guilherme, **limpeza dos dados** na produção e na homologação: apagados
  todos os clientes, apólices (com parcelas, comissões, veículos e itens), consórcios, cadastros de
  consórcio e histórico de importações. Ficaram usuários, seguradoras, ramos, configurações, agenda
  (sem cliente ligado) e o de-para de nomes. A carga real será feita pela tela de importação.
- **07/12/2026 — Módulo 1.1:** excluir usuário em Usuários (só admin): direto sem histórico; com
  histórico, transferindo tudo para outro usuário na mesma transação; auditoria da exclusão.
  Migration `excluir_usuario` só na homologação.
- **07/12/2026 — Módulo 1.1 aprovado:** migration `excluir_usuario` aplicada na produção (versão
  alinhada).
- **07/12/2026 — Correção do convite:** link de convite/senha só é validado no clique do botão
  (pré-visualizações gastavam o link, D136).
- **07/12/2026 — Correção da agenda:** aviso de data no passado em compromisso novo e formulário
  que não perde os campos em caso de erro (D137).
- **09/12/2026 — Módulo 22:** tela inicial e menu por áreas (D138); tela "E-mails lidos" e aviso
  diário removidos do sistema (D139). Migration `inicio_por_areas` só na homologação.
- **09/12/2026 — Módulo 22 e correção da agenda aprovados:** migration `inicio_por_areas`
  aplicada na produção (versão alinhada).
- **09/12/2026 — Contatos do cliente:** vários telefones (com WhatsApp) e e-mails por contato;
  "Parentesco" em pessoa física (D140). Migration `contatos_varios_telefones` só na homologação.
- **09/12/2026 — Contatos aprovado:** migration `contatos_varios_telefones` aplicada na produção.
- **09/12/2026 — Agenda:** visões dia, semana e mês e seletores de mês e ano (D141).
- **09/12/2026 — Agenda aprovada** (PR #25) e publicada na produção.
- **09/12/2026 — Carga de clientes:** 412 clientes da planilha da Uniforte cadastrados na produção;
  endereços e contatos movidos para as abas Endereços e Contatos (D143).
- **09/12/2026 — Módulo 23:** cadastro de corretores (com e sem usuário) e vários corretores por
  cliente (D142). Migration `corretores_do_cliente` só na homologação.
- **09/12/2026 — Módulo 23 aprovado:** migration `corretores_do_cliente` aplicada na produção
  (versão alinhada); 10 corretores de fora cadastrados; 396 clientes ligados aos corretores das
  apólices (581 vínculos) e responsável principal ajustado (Francisco 237, Marco Túlio 153,
  Guilherme 22) (D144).
- **09/12/2026 — Correção da agenda (Outlook):** reuniões recorrentes chegavam como "(sem
  assunto)"; agora o assunto vem da série (D145).
- **09/12/2026 — Correção dos lembretes no app:** lembrete do Outlook trazido para a Bússola,
  convite para ativar no Início e verificação a cada minuto (D146). Migration `lembretes_outlook`
  só na homologação.
- **09/12/2026 — Correção dos lembretes aprovada:** migration `lembretes_outlook` na produção
  (versão alinhada); reuniões futuras do Outlook relidas para trazer o lembrete.
- **09/12/2026 — Carga de apólices:** 764 das 782 linhas do relatório de vigentes da Uniforte
  importadas na produção (335 abertas de transporte); ficaram 14 consórcios sem valor da carta,
  1 apólice de seguradora sem cadastro ("MARILIA") e 3 repetidas. Ramos novos: RC-V, RCTA-C,
  RC ambiental, Previdência.
- **09/12/2026 — Módulo 24 (Aniversariantes):** tela, consulta da data de fundação das empresas
  e ajustes da importação (D147, D148). Migration `aniversariantes` só na homologação.
- **09/12/2026 — Módulo 25 (Faturamento):** tela de faturas por mês (falta enviar / enviada em
  dd/mm por Fulano / sem movimento), bloco Faturamento no Início com % enviadas, marcação à mão
  e automática pelos e-mails enviados (D149). Migration `faturamento` só na homologação.
- **09/12/2026 — Módulo 26 (Em andamento):** casos de endosso, renovação, cotação e sinistro com
  histórico preenchido pelos e-mails recebidos e enviados, anotações, encerrar/reabrir e vincular;
  linha no bloco Seguros do Início (D150). Migration `em_andamento` só na homologação.
- **09/12/2026 — Módulo 27 (E-mails automáticos):** lembrete da agenda por e-mail, resumo diário
  às 07:00 e planilha mensal de renovações pelo Gmail bussoladeseguros@gmail.com (D151). Migration
  `emails_automaticos` só na homologação.
- **09/12/2026 — Módulos 24, 25, 26 e 27 aprovados:** migrations `aniversariantes`, `faturamento`,
  `em_andamento` e `emails_automaticos` na produção (versões alinhadas); lembrete por e-mail passa a
  tentar de novo também quando a chamada não chega à aplicação.
- **09/12/2026 — Módulo 26.1 (Em andamento em blocos):** um bloco por caso em cada aba, com o
  histórico e as ações dentro; remover caso ou item do histórico (D153). Migration
  `andamento_excluir` só na homologação.
- **09/12/2026 — Módulo 26.1 aprovado:** migration `andamento_excluir` na produção (versão alinhada).
- **09/12/2026 — Módulo 24.1 (Incluir pessoas nos aniversários):** pessoas avulsas e data de
  nascimento nos contatos dos clientes, na tela, no Início e no resumo diário (D154). Migration
  `aniversarios_pessoas` só na homologação.
- **09/12/2026 — Módulo 24.1 aprovado:** migration `aniversarios_pessoas` na produção (versão alinhada).
- **09/12/2026 — Módulo 25.1 (Faturas lidas do PDF):** fatura marcada só com o nº da apólice no
  e-mail/PDF, valor e vencimento do boleto viram averbação, PDF guardado, botões "Abrir e-mail" e
  "Ver boleto", leitura também da caixa de entrada (Central de Relacionamento) (D152). Migration
  `faturas_pdf` só na homologação.
- **09/12/2026 — Módulo 25.1 aprovado:** migration `faturas_pdf` na produção (versão alinhada); leitura
  corrigida para o boleto no fim do PDF (Sura: R$ 536,90); desfeitas as 3 marcações erradas da Kronos e
  relidos os e-mails desde 01/12.
- **09/12/2026 — Módulo 25.2 (ajustes da releitura):** lembretes de pagamento não marcam fatura; mês da
  averbação lido da própria fatura (PDF ou nome do arquivo). Desfeitas as 16 marcações por lembrete e
  CJ Transportes passada para outubro.
- **10/12/2026 — Módulo 28 (renovações em 90 dias e status automático):** nova aba "Próximos 90 dias"
  em Renovações (blocos com histórico, etapa pelos e-mails, anotação); renovações criadas sozinhas;
  cliente ativo/inativo automático (triggers + rotina diária); Faturamento a partir de dez/26.
  Migration `renovacoes_90_status_clientes` só na homologação; pgTAP 9/9; 264 testes de unidade.
- **11/12/2026 — Módulo 28 aprovado e publicado;** comissões das 764 apólices gravadas pela planilha
  da Uniforte (exceto Neddy, 125%); 5 apólices que faltavam cadastradas (consórcios não).
- **11/12/2026 — Módulo 25.3 (fila de faturas):** e-mails de fatura entram numa fila e uma rotina de
  5 em 5 minutos lê os PDFs, com novas tentativas; varredura diária das caixas; lista de não
  identificadas no Faturamento. Migration `faturas_fila` só na homologação; pgTAP 10/10; 268 testes.
- **11/12/2026 — Módulo 25.3 publicado; 25.3.1:** a varredura de uma caixa grande não terminava em
  uma rodada e recomeçava sempre, tomando o tempo da fila. Agora a fila é lida primeiro e a
  varredura continua de onde parou (`integracoes_outlook.faturas_varredura_cursor`).
- **11/12/2026 — Módulo 25.3.2:** faturas só da Central de Relacionamento e do Faturamento (D159);
  varredura pedida à mão desde uma data (`/api/rotinas/faturas?desde=`); link do e-mail guardado por
  caixa (`faturas.email_links`, `faturas_fila.links`): "Abrir e-mail" abre a cópia de quem está olhando
  e, se não estiver na caixa dele, a tela diz em que caixa está. Migration `faturas_links_por_caixa`.
- **11/12/2026 — Módulo 15.1 (Jarvis com IA):** IA da Anthropic depois dos comandos por regras,
  com ferramentas de consulta (clientes, apólices, renovações, faturas, em andamento e os comandos
  prontos) e propostas de tarefa/compromisso para confirmar; conversa com contexto; teto mensal e
  registro de custo; Configurações → Jarvis. Migration `jarvis_ia` só na homologação; pgTAP 6/6.
- **11/12/2026 — Módulo 15.1 publicado; 15.2:** pergunta específica vai direto para a IA (D161);
  teto com vírgula aceito e diagnóstico das variáveis em Configurações → Jarvis. Sem migration.
- **11/12/2026 — Faturamento a partir de junho/26** (D157 ajustada). Sem migration.
- **11/12/2026 — Módulo 29A:** menu lateral no celular (☰), painel de perfil com foto, tema,
  notificações, instalar e compartilhar; saudação; apólices e aniversários mais claros. Migration
  `perfil_foto` só na homologação; pgTAP 3/3.
- **11/12/2026 — Módulo 29A publicado; 29B (Agenda):** nome "Agenda", compromissos iguais
  unificados e tarefa com várias pessoas. Migration `tarefa_participantes` só na homologação; pgTAP 3/3.
- **11/12/2026 — Módulo 29C:** Em andamento em lista com status e janela de histórico; "Últimas
  enviadas" no Faturamento. Sem migration.
- **12/12/2026 — Planilha de movimentos 2026 da Uniforte:** 41 clientes e 398 apólices que faltavam
  (320 vencidas, 78 vigentes marcadas "conferir se está ativa"), 552 divisões e 232 renovações
  ligadas; 196 e-mails de fatura sem apólice reprocessados (todos resolvidos ou dispensados).
- **12/12/2026 — Módulo 31 (telefones úteis):** assistência 24h com vários números em cada
  seguradora; Configurações → Telefones úteis da Uniforte (0800 de sinistro de transporte/carga e
  contatos com nome, telefone e função); números na ficha da apólice e no sinistro; Jarvis responde
  "0800 da Porto". Migration `telefones_uteis` só na homologação; pgTAP 6/6; 293 testes de unidade.
- **12/12/2026 — Módulo 31 publicado. Módulo 32 (prêmios e faturamento):** aba Faturamento na
  apólice de transporte (enviada/paga por mês, comissão sobre o líquido de cada fatura); leitor de
  boleto confere os dígitos da linha digitável. Sem migration; 297 testes de unidade.
- **14/12/2026 — Comissões:** individuais passaram a parcela por parcela; nenhuma marcada como
  recebida (aguarda relatório da Uniforte). **Módulo 33:** parcelas "sem informação" e aba
  Inadimplentes no Financeiro. Migration `parcelas_sem_informacao`; pgTAP `modulo33`; 301 testes.
- **14/12/2026 — Módulo 33 publicado. Módulo 34 (faturas fora do padrão):** análise automática das
  faturas contra os meses anteriores, aba Divergências no Faturamento, aviso ao corretor, selo na
  apólice e Jarvis. Migration `faturas_divergencias`; pgTAP `modulo34`; 304 testes.
- 14/12/2026 — Aba Divergências dividida em duas colunas: "Abaixo do normal" (esquerda) e "Acima do normal" (direita); no celular ficam uma embaixo da outra.
- 14/12/2026 — Módulo 35: Em andamento só com cliente (nome no assunto; sem cliente não abre caso; aba "A vincular" removida) e histórico com trecho do que foi tratado em cada e-mail (D169).
- 15/12/2026 — Módulo 36: Agenda unificada (compromissos e tarefas no mesmo calendário), Prospecções (ex-Comercial, sem renovações, 3 corretores, sem chance), Apólices/Endossos em abas e ordem alfabética, Documentos fora do menu, aba Consórcios (D170).
- 15/12/2026 — Módulo 37: faturas da Porto Seguro com senha (4 primeiros dígitos do CPF/CNPJ do cliente) passam a ser abertas e lidas (D171).
- 15/12/2026 — Módulo 38: compromisso particular visível para todos, com a marca de particular (D172).
- 15/12/2026 — Módulo 39: prospect e oportunidade criados a partir dos e-mails de cotação/efetivação; apólice nova fecha a oportunidade (D173). Ronaldo Zanoni Filho ME cadastrada como prospect com oportunidade em Negociação.
- 15/12/2026 — Módulo 40: apólice enviada ao segurado é cadastrada a partir do PDF (D174).
- 15/12/2026 — Módulo 40 (ajuste): comissão informada em e-mail anterior usada no cadastro da apólice e relatório diário para o administrador conferir (D175).
- 15/12/2026 — Relatório das apólices cadastradas pelo e-mail passa a ir em PDF na identidade visual da Uniforte (D175).
- 15/12/2026 — Ajuste no Faturamento: fatura da Porto com RCTR-C e RC-DC no mesmo boleto separa o valor de cada apólice (D177).
- 15/12/2026 — Módulo 41: fluxo completo do seguro acompanhado pelos e-mails, aba "Fluxo do seguro" no cliente, alertas de fluxo parado e prospect pessoa física (D176).
- 15/12/2026 — Faturamento: varredura das faturas em todas as pastas do Outlook (ex.: pasta Faturamento) e troca para a cópia movida (D177).
- 15/12/2026 — Jarvis: assistência 24h da seguradora de cada apólice do cliente e correção das apólices que não apareciam (D178).
- 15/12/2026 — Menu: Cadastros passa para dentro de Configurações (o item Configurações fica ativo nas telas de cadastros).
- 15/12/2026 — Consórcios: a aba abre nas cotas ativas (contratada, contemplada, liberada), com filtros Em negociação, Encerradas e Todas; 9 cotas da Porto Consórcio cadastradas pela planilha.
- 15/12/2026 — Faturamento (Porto): o demonstrativo de prêmios com mais de um ramo vale para todas as apólices do e-mail, mesmo quando o número foi achado em outro PDF (D177).
- 15/12/2026 — Módulo 42: Produtos Financeiros só com Consórcios (Painel, Cotas, Comissões), assembleia e lance na cota, instituições e produtos em Cadastros (D179).
- 16/12/2026 — Apólice pelo e-mail: o ramo do assunto (ex.: RC-DC) vale mais que o texto do PDF (3 apólices Allianz RC-DC estavam como Viagem e foram corrigidas). Em andamento sem sinistros (eles têm aba própria).
- 16/12/2026 — Cadastro automático completo pela consulta do CNPJ (nome fantasia, CNAE, IE, contato e endereço) e "cliente desde" pela primeira apólice; aba Fluxo do seguro fora da ficha do cliente (D180).
- 16/12/2026 — Cabeçalho: removida a barra de busca superior (Ctrl+K); o Jarvis (Ctrl+J) continua.
- 16/12/2026 — Painel dos consórcios: blocos do mês em cima; abaixo só as 3 cotas mais próximas da contemplação, sem as colunas de assembleia e lance.
- 16/12/2026 — Módulo 43 (parte 1): sinistros de transporte abertos e atualizados pelo assunto dos e-mails (D181).
- 16/12/2026 — Jarvis: "0800", guincho e socorro do cliente = assistência 24h da seguradora de cada apólice.
- 16/12/2026 — Módulo 44: consulta CNPJ no Início (janela com os dados, PDF e Adicionar como prospecção) (D182).
- 16/12/2026 — Início: consulta ANTT (RNTRC) junto à consulta CNPJ: abre o site da ANTT com o CPF/CNPJ copiado (o site tem verificação anti-robô) e grava o RNTRC no cliente.
- 16/12/2026 — Início: o campo de consulta ANTT virou só um botão "Consulta ANTT" ao lado da consulta CNPJ, que abre o site da ANTT.
- **17/12/2026 — Módulo 45 (renovações pelos e-mails, D183):** a decisão da renovação vem do
  trecho de cada e-mail (renovada, não renovar, perdida); renovação fechada cadastra a apólice nova
  sem número, preenchida depois pelo PDF; releitura `renovacoes_reler_emails(data)`; cartão de crédito
  mascarado nos trechos (TS e banco). Testes: Vitest (`cartao.test.ts`) e pgTAP (`modulo45`).
- **17/12/2026 — Módulo 45 (complemento, D184):** apólice nova do mesmo cliente e ramo perto do
  vencimento de outra é ligada a ela como renovação (gatilho `apolices_ligar_anterior`). Teste pgTAP `modulo45b`.
- **21/12/2026 — Módulo 46 (anexos do SacWeb, D185):** página receptora `/configuracoes/importar-sac`
  e script `scripts/sacweb-anexos.js` para a aba do SacWeb; regras puras em
  `src/features/importacao-sac/protocolo.ts` (número normalizado, seguradora, tipo do documento,
  PDF da apólice). Testes: Vitest (`protocolo.test.ts`).
- **21/12/2026 — Módulo 47 (Cloudflare R2, D186):** `src/lib/storage/r2.ts` (links temporários,
  envio pelo servidor, remoção), `prepararEnvio` antes do envio pelo navegador, e-mails gravando
  no R2, migration `armazenamento_r2` (espaço por lugar), backup local com o bucket do R2.
- **21/12/2026 — Trava de 99% no R2 (D187):** `r2_pode_enviar` antes de cada envio ao R2, aviso aos
  administradores. Teste pgTAP `modulo47b`.
- **22/12/2026 — Importação dos anexos do SAC concluída:** 1.179 apólices conferidas; 2.283 arquivos
  na Bússola (603 já existiam); 7 apólices não achadas no SAC e 2 com anexos indisponíveis lá.
- **22/12/2026 — Módulo 48 (Jarvis envia documentos da apólice, D188):** `src/features/jarvis/documentos.ts`
  (entende o pedido, ramos, nomes, apólice atual) e `documentos-servidor.ts` (busca e perguntas com
  botões); respostas `arquivos` e `escolher` no painel (Abrir, Baixar, Compartilhar); ferramenta
  `enviar_documento` da IA. Sem migration.
- **28-29/12/2026 — Módulo 49 (hospedagem na Cloudflare, D189):** a Vercel pausou o projeto por
  excesso de processamento. Next 16.5 + OpenNext; Workers `bussola-homolog` e `bussola-prod`;
  publicação por `.github/workflows/publicar.yml`; `cacheComponents` desligado (telas dinâmicas);
  CORS do R2 com os novos endereços; links dos e-mails e workflows apontando para a Cloudflare;
  rotinas de faturas (só com trabalho) e Outlook (horário comercial) mais econômicas.
- **29/12/2026 — Endereço novo:** a conta da Cloudflare passou a usar o subdomínio
  `bussolaseguros.workers.dev` e os Workers foram renomeados: produção em
  https://app.bussolaseguros.workers.dev e homologação em https://homolog.bussolaseguros.workers.dev
  (`bussola.workers.dev` já era de outra conta).
- **30/12/2026 — Módulo 50 (Bússola enxuta, D190):** removidas as páginas e o código de Prospecções,
  Renovações, Em Andamento, Sinistros, Faturamento, Consórcios, Financeiro e Relatórios, a leitura de
  e-mails e o fluxo do seguro. Migrations `enxugar_modulo50` (tabelas, colunas, funções, gatilhos e
  rotinas) e `enxugar_modulo50_auxiliares`; Início por áreas (Meu dia, Clientes, Seguros); Jarvis com
  "vencimentos"; Modo TV com `ranking_producao`. Backup dos dados apagados entregue antes. Testes:
  Vitest ajustados e pgTAP `modulo50_enxugar`.
- **30/12/2026 — Módulo 51 (dados do SacWeb, D191):** migration `sac_dados` (tabelas `sac_*` com RLS,
  `sac_gravar`, `sac_sincronizar`, regras de ramo, meta "Comissão recebida", lembrete diário),
  `public/sac/atualizar.js` (favorito), `/configuracoes/sac` (receptor e histórico), telas
  `/comissoes` e `/comissoes/gestor`, aba "SAC" no cliente e na apólice. Testes: Vitest
  (`src/features/sac/protocolo.test.ts`) e pgTAP `modulo51_sac`.

### Módulo 51b — desempenho da sincronização do SAC (30/12/2026)

- No 2º bloco da carga inicial (jul–dez/2025) a sincronização estourou o tempo limite de 8 s do banco.
- Migration `sac_desempenho`: índices pela numeração normalizada nas tabelas do SAC e a sincronização
  só altera apólice/divisão de corretores quando algo mudou (menos escrita e menos auditoria).

### Módulo 52 — nome Tríade, logo e endereço novo (30/12/2026, D192)

- Nome "Tríade" em todas as telas, e-mails, Jarvis, app instalado e notificações; logo novo no menu e no login; ícones do app.
- Endereço: `app.triadeseg.workers.dev` (subdomínio da conta Cloudflare trocado). Atualizados código, Supabase Auth (URLs) e o cofre `url_app`.

- 31/12/2026: logo trocado pela versão sem âncora (letras vazadas), em todas as telas e ícones.
