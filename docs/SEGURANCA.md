# Segurança, LGPD e revisão semestral

Revisão completa feita no Módulo 17 (07/12/2026). **Repetir a cada 6 meses** (próxima: 06/2027),
seguindo o checklist do fim deste arquivo.

## Como a Bússola se protege

| Camada              | O que existe                                                                                                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login               | Supabase Auth com e-mail e senha; sem cadastro aberto (só convite do admin). Sessão em cookie seguro; toda tela logada confere a sessão no servidor (`proxy.ts` + layout).                                                                                                   |
| Permissões no banco | **RLS em todas as tabelas**, com políticas escritas. As telas consultam com a sessão do usuário (`criarClienteServidor`), então o banco decide o que cada um vê. A chave secreta só é usada por rotinas do sistema (cron, heartbeat, Outlook), nunca pela IA ou pelo Jarvis. |
| Visibilidade        | Todos os usuários ativos veem tudo (D-02/12), menos compromissos particulares da agenda (só o dono) e o que é pessoal: frases do Jarvis, conexão do Outlook, notificações.                                                                                                   |
| Funções do banco    | Nenhuma função pode ser chamada sem login. Funções privilegiadas (`security definer`) têm `search_path` fixo. As de rotina só rodam pela chave secreta ou pelo admin.                                                                                                        |
| Segredos            | Nunca no código nem no chat. Vercel: `SUPABASE_SECRET_KEY`, `BACKUP_HEARTBEAT_TOKEN`, `MICROSOFT_*`. Supabase Vault: `rotina_segredo`, `url_funcoes`, `url_app`, chaves VAPID e os tokens do Outlook de cada usuário. GitHub Secrets: backup semanal.                        |
| Arquivos            | Bucket `documentos` **privado**; download só por link assinado e temporário, gerado depois de conferir a permissão.                                                                                                                                                          |
| Navegador           | Cabeçalhos de segurança em todas as respostas: sem `iframe` de outros sites, `nosniff`, HSTS, `Referrer-Policy`, câmera e localização desligadas, microfone só no próprio site (voz do Jarvis), sem `X-Powered-By`.                                                          |
| Rotas de API        | `/api/backup/heartbeat` (token) e `/api/integracoes/outlook/sincronizar` (segredo das rotinas) recusam chamadas sem autorização.                                                                                                                                             |
| Dependências        | `npm audit` sem vulnerabilidades na revisão.                                                                                                                                                                                                                                 |

## LGPD

- **Acesso mínimo:** cada consulta passa pelo RLS; o Jarvis e as integrações rodam com a sessão de
  quem pediu. A integração do Outlook pede calendário e leitura de e-mails (`Mail.Read`, sem envio); dos e-mails, só os de seguro geram registro, e só com o resumo e os PDFs.
- **Registro de acesso:** abrir dados sensíveis (ficha do cliente, documentos, sinistros) grava
  `visualizacao_sensivel` na auditoria (`registrar_acesso`).
- **Auditoria imutável:** ninguém altera nem apaga, nem pela chave secreta. Não guarda o conteúdo de
  compromissos particulares (D12).
- **Retenção (D121):**

| Dado                                           | Quanto tempo fica                          |
| ---------------------------------------------- | ------------------------------------------ |
| Auditoria (alterações)                         | 5 anos                                     |
| Auditoria (logins e acessos a dados sensíveis) | 2 anos                                     |
| Notificações                                   | lidas 90 dias; qualquer uma 180 dias (D66) |
| Registro das rotinas                           | 1 ano (D66)                                |
| Frases não entendidas pelo Jarvis              | 60 dias (D120)                             |
| Backups                                        | conforme `docs/BACKUP.md`                  |

- **Pedido de titular (acesso, correção, exclusão):** o admin localiza o cliente, mostra ou corrige
  os dados na ficha e, se for exclusão (e não houver obrigação legal de guardar, como apólices
  vigentes), apaga o cliente e os documentos dele. A auditoria guarda o registro de que houve a
  exclusão.

## Testes que rodam a cada mudança (CI)

- `supabase/tests/modulo17_seguranca.test.sql`: toda tabela com RLS e políticas; nenhuma função
  aberta sem login; `search_path` fixo; bucket privado; auditoria imutável e retenção.
- pgTAP de cada módulo: quem vê e quem altera o quê.
- `tests/e2e/modulo17.spec.ts`: cabeçalhos de segurança, nenhuma tela interna sem login, APIs
  internas recusando chamadas sem autorização, acessibilidade das telas públicas (axe, WCAG A/AA).
- Playwright em celular, tablet e notebook.

## Pontos de atenção (decisões do Guilherme)

1. **Contraste do botão laranja (D123):** texto branco sobre o laranja da marca (#FE5C01) tem
   contraste de 3,1:1; o mínimo recomendado (WCAG AA) é 4,5:1. Opção: escurecer o laranja só nos
   botões para #CC4A00 (4,6:1), mantendo o laranja da marca no resto.
2. **Supabase Auth:** a "proteção contra senhas vazadas" (HaveIBeenPwned) só existe no plano pago
   do Supabase; no plano gratuito fica desligada. O prazo do link de e-mail (OTP) está acima de 1
   hora; recomendado deixar em 1 hora (Supabase → Authentication → Providers → Email → _Email OTP
   Expiration_ = 3600) nos dois projetos.
3. **Segredo da Microsoft:** vence em 12/2028. Criar outro antes e trocar `MICROSOFT_CLIENT_SECRET`
   na Vercel.

## Checklist da revisão semestral

1. Supabase → Advisors (segurança e desempenho) nos dois projetos: nenhum aviso novo de nível WARN
   além dos conhecidos (pg_net no schema public, funções de rotina chamáveis pelo admin).
2. CI verde na `main` (inclui as invariantes de segurança).
3. `npm audit --omit=dev` sem vulnerabilidades altas; atualizar Next, Supabase e dependências.
4. Usuários: Configurações → Usuários. Desativar quem saiu; conferir que só o Guilherme é admin.
5. Integrações: Microsoft Entra ID → app Bussola. Permissões só delegadas (`Calendars.ReadWrite`,
   `Mail.Read`, `User.Read`, `offline_access`, `openid`, `profile`); validade do segredo. Conferir
   uma amostra da tela "E-mails lidos" (ações automáticas corretas).
6. Vercel e GitHub: quem tem acesso ao projeto; variáveis de ambiente sem sobras.
7. Backups: último backup diário e semanal com sucesso (Início → aviso de backup) e um teste de
   restauração por ano (`docs/BACKUP.md`).
8. Auditoria: Supabase → tabela `auditoria`, olhar uma amostra de `visualizacao_sensivel` e de
   `delete` dos últimos 6 meses.
9. Registrar a revisão em `docs/PROGRESSO.md` (Histórico).
