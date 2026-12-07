import { expect, test } from '@playwright/test'

test('as telas de agenda e tarefas exigem login', async ({ page }) => {
  for (const rota of [
    '/agenda',
    '/agenda?semana=2026-12-07',
    '/agenda/tarefas',
    '/agenda/novo',
    '/tarefas',
    '/agenda/00000000-0000-0000-0000-000000000000',
    '/agenda/00000000-0000-0000-0000-000000000000/editar',
  ]) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})
