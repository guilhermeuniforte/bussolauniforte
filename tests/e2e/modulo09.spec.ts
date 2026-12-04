import { expect, test } from '@playwright/test'

test('as telas do comercial exigem login', async ({ page }) => {
  for (const rota of [
    '/comercial',
    '/comercial?visao=lista',
    '/comercial/nova',
    '/comercial/carteira',
    '/comercial/indicadores?periodo=ano',
    '/comercial/00000000-0000-0000-0000-000000000000',
    '/comparativo?oportunidade=00000000-0000-0000-0000-000000000000',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
