import { expect, test } from '@playwright/test'

test('a página inicial mostra "Bússola — em construção" sem rolagem horizontal', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Bússola')
  await expect(page.getByRole('heading', { name: 'Bússola' })).toBeVisible()
  await expect(page.getByText('Em construção')).toBeVisible()

  const rolagemHorizontal = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(rolagemHorizontal).toBe(false)
})

test('a rota de saúde responde', async ({ request }) => {
  const resposta = await request.get('/api/saude')
  expect(resposta.ok()).toBe(true)
  expect(await resposta.json()).toMatchObject({ ok: true })
})
