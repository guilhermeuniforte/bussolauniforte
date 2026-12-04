import { expect, test } from '@playwright/test'

test('as telas do financeiro exigem login', async ({ page }) => {
  for (const rota of [
    '/financeiro',
    '/financeiro/parcelas?status=atrasada',
    '/financeiro/comissoes?mes=2026-12',
    '/financeiro/conferencia',
    '/financeiro/conferencia/00000000-0000-0000-0000-000000000000',
    '/financeiro/extrato',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
