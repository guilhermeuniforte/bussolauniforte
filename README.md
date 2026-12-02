# Bússola

Sistema de gestão (ERP + CRM) da corretora: clientes, apólices, endossos, renovações, comissões,
comercial, sinistros, linha financeira, agenda, painéis e assistente.

- Produção: https://bussolauniforte.vercel.app
- Instruções do projeto: [`CLAUDE.md`](CLAUDE.md)
- Documentação: [`docs/`](docs/) — arquitetura, decisões, modelo de dados, progresso e backup

## Desenvolvimento

```bash
npm ci
cp .env.example .env.local   # preencha com o projeto Supabase de homologação
npm run dev                  # http://localhost:3000
npm run verificar            # lint + tipos + formatação + testes
npm run test:e2e             # testes de tela (celular, tablet, notebook)
```
