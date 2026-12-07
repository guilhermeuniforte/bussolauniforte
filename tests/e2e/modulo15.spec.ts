import { expect, test } from '@playwright/test'

test('Jarvis e Treinar o Jarvis exigem login', async ({ page }) => {
  for (const rota of ['/jarvis', '/jarvis/treinar']) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
