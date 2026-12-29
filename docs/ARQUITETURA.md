# Arquitetura

## Visão geral

```
 Navegador / app instalado (PWA)
            │  HTTPS
            ▼
 Cloudflare Workers (Next.js 16, OpenNext) ── telas, Server Actions, rotas /api ──┐
            │  sessão do usuário (RLS vale)                    │ adaptadores
            ▼                                                  ▼
 Supabase (São Paulo)                              Outlook / Microsoft Graph (M13)
   Postgres + RLS + auditoria                      IA (desligada por padrão, M15)
   Auth (só convite)
   Storage (bucket privado)
   pg_cron (rotinas diárias)
            ▲                          ▲
            │ pg_dump + cópia          │ pg_dump semanal (cifrado com age)
            │ incremental (diário)     │
 Máquina Windows no escritório   GitHub Actions
 (backup local, restic)          (CI, manter-ativo, backup semanal)
```

## Princípios

1. **O navegador nunca fala direto com e-mail ou IA.** Tudo passa pelo servidor (Cloudflare Workers, D189).
2. **O banco só devolve o que o usuário pode ver.** As consultas usam a sessão do usuário, então o
   RLS vale até para o assistente de IA. A chave secreta só é usada em rotinas do sistema.
3. **Integrações trocáveis.** Storage, e-mail, IA e transcrição ficam atrás de interfaces em
   `src/lib/storage` e `src/integrations/*`.
4. **Sem dependência exclusiva da Vercel.** Rotinas agendadas no Supabase pg_cron (e GitHub
   Actions), nada de Edge Config/KV. Migrar para o Netlify deve levar poucas horas.
5. **Nenhuma parte do sistema depende da máquina do escritório.** Ela só guarda cópias: se
   desligar, o sistema continua funcionando e o painel avisa que o backup atrasou.

## Ambientes e deploy

- **Branch `main`** → produção (bussola-prod.guilhermeuniforte.workers.dev + Supabase `bussola-v2-prod`).
- **Outras branches** → Worker de homologação (bussola-homolog) apontando para o Supabase `bussola-v2-homolog`
  (dados fictícios).
- **Migrations:** criadas em `supabase/migrations/`, testadas na homologação, aplicadas em
  produção só depois da aprovação do módulo.
- **CI (GitHub Actions):** lint, tipos, formatação, testes de unidade, build e Playwright a cada
  push.

## Limites do modo gratuito (monitorados no painel do admin)

| Recurso                       | Limite grátis                       | Alerta                     |
| ----------------------------- | ----------------------------------- | -------------------------- |
| Banco Supabase                | 500 MB                              | 80%                        |
| Storage Supabase              | 1 GB (depois: Cloudflare R2, 10 GB) | 80%                        |
| Download do Supabase (egress) | 5 GB/mês                            | 80%                        |
| Vercel Hobby                  | uso de funções e banda do plano     | 80%                        |
| Pausa do Supabase             | após 7 dias sem uso                 | rotina diária mantém ativo |

## Rotas de infraestrutura

| Rota                         | Uso                                                     |
| ---------------------------- | ------------------------------------------------------- |
| `GET /api/saude`             | monitor de disponibilidade; `?banco=1` consulta o banco |
| `POST /api/backup/heartbeat` | aviso de cada backup (token `BACKUP_HEARTBEAT_TOKEN`)   |
