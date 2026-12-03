import { expect, test } from '@playwright/test'

test('as telas de documentos exigem login', async ({ page }) => {
  for (const rota of [
    '/documentos',
    '/documentos?situacao=lixeira',
    '/cadastros/tipos-documento',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})

test('a consulta de CNPJ do sistema exige login', async ({ request }) => {
  const r = await request.get('/api/consulta/cnpj/00000000000191')
  expect(r.status()).toBe(401)
})
