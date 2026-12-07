import { expect, test } from '@playwright/test'

test('Importação de planilha exige login', async ({ page }) => {
  await page.goto('/configuracoes/importacao')
  await expect(page).toHaveURL(/\/entrar/)
})
