import { expect, test } from '@playwright/test'

test('respostas trazem os cabeçalhos de segurança', async ({ request }) => {
  const r = await request.get('/entrar')
  const h = r.headers()
  expect(h['x-frame-options']).toBe('DENY')
  expect(h['x-content-type-options']).toBe('nosniff')
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(h['permissions-policy']).toContain('camera=()')
  expect(h['x-powered-by']).toBeUndefined()
})

test('nenhuma tela interna abre sem login', async ({ page }) => {
  for (const rota of [
    '/',
    '/clientes',
    '/apolices',
    '/renovacoes',
    '/financeiro',
    '/comercial',
    '/credito',
    '/agenda',
    '/sinistros',
    '/documentos',
    '/metas',
    '/relatorios',
    '/jarvis',
    '/emails',
    '/configuracoes',
    '/admin/usuarios',
    '/tv',
  ]) {
    await page.goto(rota)
    await expect(page, rota).toHaveURL(/\/entrar/)
  }
})

test('rotas de API internas recusam chamadas sem autorização', async ({ request }) => {
  expect((await request.post('/api/backup/heartbeat', { data: {} })).status()).toBe(401)
  expect((await request.post('/api/integracoes/outlook/sincronizar')).status()).toBe(401)
})

test('telas públicas sem problemas graves de acessibilidade', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  for (const rota of ['/entrar', '/esqueci-senha', '/instalar', '/offline']) {
    await page.goto(rota)
    // Contraste do botão laranja da marca (3,1:1) fica fora: cor mantida por decisão (D123).
    const r = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules(['color-contrast'])
      .analyze()
    const graves = r.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
    expect(graves.map((v) => `${rota}: ${v.id} — ${v.help}`)).toEqual([])
  }
})
