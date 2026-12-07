import { expect, test } from '@playwright/test'

test('as telas de sinistros exigem login', async ({ page }) => {
  for (const rota of [
    '/sinistros',
    '/sinistros?situacao=concluidos',
    '/sinistros/novo',
    '/sinistros/configuracao',
    '/sinistros/00000000-0000-0000-0000-000000000000',
    '/sinistros/00000000-0000-0000-0000-000000000000/editar',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
