import { expect, test } from '@playwright/test'

test('as telas de cadastros exigem login', async ({ page }) => {
  for (const rota of [
    '/cadastros',
    '/cadastros/seguradoras',
    '/cadastros/seguradoras/00000000-0000-0000-0000-000000000000',
    '/cadastros/ramos',
    '/cadastros/produtos',
    '/cadastros/parceiros',
    '/cadastros/comissoes',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
