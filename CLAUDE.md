# Tríade (antiga Bússola) — instruções do projeto

Leia este arquivo e os arquivos em `docs/` antes de qualquer tarefa. A memória do projeto fica
no repositório, não na conversa.

@AGENTS.md

## O que é

ERP + CRM (nome na tela: **Tríade**, D192) de uma corretora de seguros que trabalha em co-corretagem com a Uniforte Seguros.
Cobre todos os ramos de seguro (transporte/cargas, auto, caminhão, frota, vida, vida em grupo,
residencial, empresarial, RC, garantia, garantia aduaneira, viagem etc.).

- **Módulos ativos (D190, 30/12/2026):** Início, Agenda/tarefas, Clientes, Apólices (endossos e
  documentos), Comissões e dados do SacWeb (Módulo 51, D191), Metas, Aniversariantes, Jarvis, Modo TV e cadastros. Prospecções, Renovações, Em
  Andamento, Sinistros, Faturamento, Consórcios, Financeiro, Relatórios e a leitura de e-mails foram
  removidos de vez; o Outlook serve só para a agenda.

- **Usuários:** Guilherme (admin), Marco Túlio e Francisco (corretores).
  E-mails: guilherme@, marco.tulio@ e francisco@uniforteseguros.com.br.
- **Visibilidade (decisão de 02/12/2026):** todos os usuários ativos veem e editam tudo.
  A regra mora nas funções `pode_ver_cliente()` / `pode_editar_cliente()` (Módulo 1), que hoje
  sempre liberam; restringir no futuro é mudar só essas funções. Compromissos particulares da
  agenda também são vistos por todos, com a marca "Compromisso particular"; só o dono altera ou
  exclui (D172, 15/12/2026, substitui a regra antiga de "só o dono vê").
- **Endereço de produção:** https://app.triadeseg.workers.dev (Cloudflare Workers,
  sem domínio próprio). Homologação: https://homolog.triadeseg.workers.dev.
- **Dados iniciais:** não há migração da Bússola antiga. Apólices existentes vêm da planilha do
  sistema da Uniforte (Configurações → Importar planilha, Módulo 21, D129).

## Stack

Next.js 16.5 (App Router, `proxy.ts` no lugar de `middleware.ts`, `cacheComponents` DESLIGADO e
todas as telas dinâmicas — D189) · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres,
Auth, Storage, RLS, pg_cron) · Zod 4 · Vitest · Playwright · GitHub Actions · hospedagem na
**Cloudflare Workers Paid (US$ 5/mês)** pelo adaptador OpenNext (`@opennextjs/cloudflare`).

**Custos:** Cloudflare Workers Paid (hospedagem) + R2 (arquivos, até 10 GB grátis) + Supabase Free +
GitHub; a IA do Jarvis (Anthropic) é paga à parte. A Vercel Hobby pausou o projeto em 27/12/2026
por excesso de processamento e não permite uso comercial (D189). Não use nada exclusivo de um
provedor como peça essencial.

## Estrutura de pastas

```
src/app/                 rotas (páginas e API)
src/features/<modulo>/   componentes, ações, validações (Zod) e testes de cada módulo
src/components/ui/       componentes base (shadcn/ui, adicionados à mão)
src/lib/                 clientes Supabase, env, formatadores, storage
src/lib/storage/         TODO acesso a arquivos passa por aqui (troca futura para Cloudflare R2)
src/integrations/        adaptadores: email (Gmail para envio; Outlook/Graph só agenda), ia, transcricao
supabase/migrations/     migrations versionadas (única forma de mudar o banco)
tests/e2e/               Playwright (celular, tablet, notebook)
backup-local/            scripts da máquina Windows de backup diário
docs/                    ARQUITETURA, DECISOES, MODELO-DE-DADOS, PROGRESSO, BACKUP, SEGURANCA
```

## Convenções de código

- Nomes de domínio em português (tabelas, colunas, funções, arquivos de feature).
  Tabelas no plural e em snake_case (`apolices`, `regras_comissao`).
- Interface em português do Brasil; datas dd/mm/aaaa; valores em R$; fuso America/Sao_Paulo.
  Use `src/lib/formatadores.ts`.
- Validação com Zod; o mesmo schema vale na tela, na Server Action/API e nas ferramentas da IA.
- Consultas com a sessão do usuário (`criarClienteServidor`), para o RLS valer.
  `criarClienteServico` (chave secreta) só para rotinas do sistema, nunca para a IA.
- Prêmio (dinheiro do cliente para a seguradora) e comissão (receita da corretora) são sempre
  campos e totais separados.
- Toda funcionalidade com IA tem um caminho sem IA (a IA vem desligada por padrão).
- Formatação: Prettier (sem ponto e vírgula, aspas simples). Rode `npm run verificar` antes de
  entregar.
- O registro do shadcn/ui não é acessível no ambiente do Claude: componentes são escritos à mão
  seguindo o padrão do shadcn (`components.json` já configurado).
- Reaproveite os componentes padrão antes de criar novos (veja todos em `/design`):
  `src/components/ui/*` (botão, campo, abas, diálogo, menu, badge de status, toaster) e
  `src/components/padroes/*` (TabelaDados, CampoMascara, CabecalhoPagina, CartaoIndicador/ValorReais,
  LinhaDoTempo, EstadoVazio/EstadoErro/CarregandoLista, ConfirmarAcao).
- Máscaras e validações brasileiras em `src/lib/br/` (CPF, CNPJ alfanumérico, telefone, CEP, placa,
  data dd/mm/aaaa, moeda). Colunas da TabelaDados têm funções: defina-as num componente `'use client'`.
- Toda página logada fica em `src/app/(app)/` (o layout desenha menu e cabeçalho e confere a sessão).
  Quando um módulo ficar pronto, tire `emBreveModulo` do item em `src/features/navegacao/itens.ts`.
- Leitura de cookies/sessão em página ou layout continua dentro de `<Suspense>` (carregamento em
  partes). O `cacheComponents` está desligado: o OpenNext não completa as telas pré-montadas (D189).
- Revisão visual local: `npm run dev` e abrir `http://localhost:3000/dev/vitrine` (use `localhost`,
  não `127.0.0.1`: o Next bloqueia o recarregamento automático em outra origem e a página não reage).

## REGRAS FIXAS

- Nunca peça senhas, tokens ou chaves pelo chat. Diga qual variável criar e onde; o usuário
  cadastra (Cloudflare, Supabase, GitHub Secrets ou o cofre da máquina de backup).
- Nunca contrate serviços, mude planos ou apague dados sem aprovação explícita.
- Toda tabela nasce com RLS ativado e políticas escritas. Toda mudança de banco é por migration.
- Antes de programar qualquer módulo, apresente um plano curto e espere aprovação.
- Uma branch por módulo (ex.: `modulo-04-clientes`); só junte na `main` depois da aprovação.
- Todo módulo entrega testes e atualiza `docs/PROGRESSO.md` (e `docs/DECISOES.md` se decidir algo).
- Interface em português do Brasil, datas dd/mm/aaaa, valores em R$.
- LGPD: dados pessoais (CPF, documentos, sinistros) com acesso mínimo e registro de acesso.
  A auditoria NÃO guarda o conteúdo de eventos privados da agenda, e a política de retenção
  vale também para a tabela de auditoria.
- Produção só recebe o que foi aprovado na homologação.

## Ambientes

| Ambiente    | Supabase                  | Cloudflare Workers                                   |
| ----------- | ------------------------- | ---------------------------------------------------- |
| Local       | `supabase start` (Docker) | `npm run dev` (`npm run cf:preview` simula o Worker) |
| Homologação | `bussola-v2-homolog`      | `homolog` (qualquer branch, a última publicada)      |
| Produção    | `bussola-v2-prod`         | `app` (branch `main`)                                |

Publicação: `.github/workflows/publicar.yml` (GitHub Secrets `CLOUDFLARE_API_TOKEN` e
`CLOUDFLARE_ACCOUNT_ID`). As variáveis secretas do servidor ficam no painel da Cloudflare, em cada
Worker (Settings → Variables and Secrets). As públicas (`NEXT_PUBLIC_*`) estão no workflow.
O endereço que as rotinas do pg_cron chamam fica no cofre do banco (`vault`, segredo `url_app`).

Os dois projetos Supabase ficam na organização "aTrinca" (plano Free), região São Paulo (sa-east-1):

- Homologação `bussola-v2-homolog`: ref `xrbwstbzfdritrcdeksh` — https://xrbwstbzfdritrcdeksh.supabase.co
- Produção `bussola-v2-prod`: ref `jzxeaffjkbzvdepdfoxc` — https://jzxeaffjkbzvdepdfoxc.supabase.co

Depois de juntar um módulo na `main`, confira se o workflow "Publicar na Cloudflare" da `main`
terminou com sucesso (`gh run list --workflow publicar.yml`). Como a homologação é um Worker só,
a branch publicada por último é a que está lá: confira antes de testar.

Migrations aplicadas pelo conector do Supabase recebem a versão do momento da aplicação; renomeie o
arquivo local para a mesma versão (veja `list_migrations`), para o CLI e o banco ficarem iguais.

## Comandos

```
npm run dev            desenvolvimento
npm run verificar      lint + tipos + formatação + testes de unidade
npm run test:e2e       Playwright (PLAYWRIGHT_CANAL=chrome para usar o Chrome instalado)
npm run db:nova-migration -- <nome>
```
