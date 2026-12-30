import { expect, test } from '@playwright/test'

test('metas e Modo TV exigem login', async ({ page }) => {
  for (const rota of ['/metas', '/metas?situacao=encerradas', '/tv']) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
