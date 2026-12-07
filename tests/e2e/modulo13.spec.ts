import { expect, test } from '@playwright/test'

test('a tela de integrações exige login', async ({ page }) => {
  await page.goto('/configuracoes/integracoes')
  await expect(page).toHaveURL(/\/entrar\?proxima=/)
})

test('conectar o Outlook sem login volta para a tela de entrada', async ({ page }) => {
  await page.goto('/api/integracoes/outlook/conectar')
  await expect(page).toHaveURL(/\/entrar/)
})

test('a rota de sincronização recusa chamadas sem o segredo das rotinas', async ({ request }) => {
  const r = await request.post('/api/integracoes/outlook/sincronizar')
  expect(r.status()).toBe(401)
})
