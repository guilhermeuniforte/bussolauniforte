import { expect, test } from '@playwright/test'

test('metas, relatórios e Modo TV exigem login', async ({ page }) => {
  for (const rota of [
    '/metas',
    '/metas?situacao=encerradas',
    '/relatorios',
    '/relatorios?base=comissoes&agrupar=corretor',
    '/tv',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
