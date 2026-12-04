import { expect, test } from '@playwright/test'

test('as telas de crédito e consórcio exigem login', async ({ page }) => {
  for (const rota of [
    '/credito',
    '/credito?situacao=concluidas',
    '/credito/nova',
    '/credito/comissoes?status=abertas',
    '/credito/cadastros',
    '/credito/00000000-0000-0000-0000-000000000000',
    '/credito/00000000-0000-0000-0000-000000000000/editar',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
