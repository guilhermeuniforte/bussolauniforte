import { expect, test } from '@playwright/test'

test('o app é instalável: manifest, ícones e service worker acessíveis sem login', async ({
  request,
}) => {
  const manifest = await request.get('/manifest.webmanifest')
  expect(manifest.ok()).toBe(true)
  const dados = await manifest.json()
  expect(dados).toMatchObject({ name: 'Bússola', display: 'standalone', lang: 'pt-BR' })
  for (const icone of dados.icons) {
    expect((await request.get(icone.src)).ok()).toBe(true)
  }
  const sw = await request.get('/sw.js')
  expect(sw.ok()).toBe(true)
  expect(await sw.text()).toContain("addEventListener('push'")
  expect((await request.get('/apple-icon.png')).ok()).toBe(true)
})

test('a página sem internet e a de instalação abrem sem login', async ({ page }) => {
  await page.goto('/offline')
  await expect(page.getByRole('heading', { name: 'Sem internet' })).toBeVisible()
  await page.goto('/instalar')
  await expect(page.getByRole('heading', { name: 'Instalar a Bússola' })).toBeVisible()
  // Cada aparelho vê as instruções da sua plataforma (iPhone ou Android/computador).
  await expect(page.getByText(/Adicionar à (Tela de Início|tela inicial)/).first()).toBeVisible()
})

test('as telas novas exigem login', async ({ page }) => {
  for (const rota of ['/perfil', '/configuracoes', '/design']) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/entrar\?proxima=/)
  }
})

test('a vitrine de desenvolvimento não existe em produção', async ({ request }) => {
  // Em produção ela não é rota pública (vai para o login) e, mesmo logado, responde 404.
  const resposta = await request.get('/dev/vitrine', { maxRedirects: 0 })
  expect([307, 404]).toContain(resposta.status())
  expect(await resposta.text()).not.toContain('Vitrine do visual')
})

test('o tema escuro salvo é aplicado antes de pintar a tela', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: 'bussola-tema', value: 'escuro', url: baseURL! }])
  await page.goto('/entrar')
  await expect(page.locator('html')).toHaveClass(/dark/)
  const fundo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(fundo).toBe('rgb(20, 20, 58)') // marinho profundo #14143A

  await context.addCookies([{ name: 'bussola-tema', value: 'claro', url: baseURL! }])
  await page.reload()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
})
