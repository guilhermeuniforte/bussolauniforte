import { expect, test } from '@playwright/test'

test('as telas de clientes exigem login', async ({ page }) => {
  for (const rota of [
    '/clientes',
    '/clientes/novo',
    '/clientes/00000000-0000-0000-0000-000000000000',
    '/clientes/00000000-0000-0000-0000-000000000000/editar',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
