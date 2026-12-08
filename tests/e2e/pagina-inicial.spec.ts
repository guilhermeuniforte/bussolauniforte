import { expect, test, type Page } from '@playwright/test'

async function semRolagemHorizontal(page: Page) {
  const rola = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(rola).toBe(false)
}

test('sem sessão, o início leva para o login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/entrar$/)
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  await semRolagemHorizontal(page)
})

test('sem sessão, a área do admin leva para o login guardando o destino', async ({ page }) => {
  await page.goto('/admin/usuarios')
  await expect(page).toHaveURL(/\/entrar\?proxima=%2Fadmin%2Fusuarios$/)
})

test('o login valida os campos antes de consultar o servidor', async ({ page }) => {
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill('nao-e-email')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText('Informe um e-mail válido.')).toBeVisible()
  await expect(page.getByText('Informe a senha.')).toBeVisible()
})

test('abrir o link de convite não usa o token: só o clique no botão', async ({ page }) => {
  // Pré-visualizações (WhatsApp, Outlook, Teams) abrem o link sozinhas; não podem gastá-lo.
  await page.goto('/auth/confirmar?token_hash=tokeninvalido123&type=invite')
  await expect(page).toHaveURL(/\/auth\/confirmar/)
  await page.getByRole('button', { name: 'Criar minha senha' }).click()
  await expect(page).toHaveURL(/aviso=link-invalido/)
  await expect(page.getByText(/expirou ou já foi usado/)).toBeVisible()
})

test('link de convite incompleto avisa sem botão', async ({ page }) => {
  await page.goto('/auth/confirmar?token_hash=invalido')
  await expect(page.getByText(/link está incompleto/)).toBeVisible()
})

test('a página de esqueci minha senha orienta a pedir o link ao admin', async ({ page }) => {
  await page.goto('/esqueci-senha')
  await expect(page.getByText(/link de redefinição de senha/)).toBeVisible()
  await page.getByRole('link', { name: 'Voltar para o login' }).click()
  await expect(page).toHaveURL(/\/entrar$/)
  await semRolagemHorizontal(page)
})

test('a rota de saúde responde sem login', async ({ request }) => {
  const resposta = await request.get('/api/saude')
  expect(resposta.ok()).toBe(true)
  expect(await resposta.json()).toMatchObject({ ok: true })
})
