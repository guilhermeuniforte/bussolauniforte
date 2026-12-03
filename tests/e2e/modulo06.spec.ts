import { expect, test } from '@playwright/test'

test('as telas de apólices exigem login', async ({ page }) => {
  for (const rota of [
    '/apolices',
    '/apolices/nova',
    '/apolices/nova?renovar=00000000-0000-0000-0000-000000000000',
    '/apolices/00000000-0000-0000-0000-000000000000',
    '/apolices/00000000-0000-0000-0000-000000000000/editar',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
