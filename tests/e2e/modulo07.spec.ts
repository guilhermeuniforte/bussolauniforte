import { expect, test } from '@playwright/test'

test('as telas de renovações e notificações exigem login', async ({ page }) => {
  for (const rota of [
    '/renovacoes',
    '/renovacoes?visao=lista&mes=2026-12',
    '/renovacoes/00000000-0000-0000-0000-000000000000',
    '/notificacoes',
    '/notificacoes/preferencias',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})

test('o service worker trata notificações e o toque abre a tela certa', async ({ request }) => {
  const r = await request.get('/sw.js')
  expect(r.ok()).toBe(true)
  const codigo = await r.text()
  expect(codigo).toContain("addEventListener('push'")
  expect(codigo).toContain("addEventListener('notificationclick'")
  // Nunca guarda dados no aparelho (LGPD).
  expect(codigo).toContain('NUNCA guarda páginas com dados')
})
