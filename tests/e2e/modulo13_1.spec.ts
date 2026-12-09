import { expect, test } from '@playwright/test'

test('Regras de leitura exigem login', async ({ page }) => {
  for (const rota of ['/cadastros/leitura-emails']) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar/)
  }
})
