import { expect, test } from '@playwright/test'

test('E-mails lidos e regras de leitura exigem login', async ({ page }) => {
  for (const rota of ['/emails', '/emails?ver=feitos', '/cadastros/leitura-emails']) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar/)
  }
})
