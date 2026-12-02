import { describe, expect, it } from 'vitest'
import { destinoSeguro, ehRotaDeSenha, ehRotaPublica, montarLinkConfirmacao } from './rotas'

describe('rotas de autenticação', () => {
  it('reconhece as páginas públicas', () => {
    expect(ehRotaPublica('/entrar')).toBe(true)
    expect(ehRotaPublica('/esqueci-senha')).toBe(true)
    expect(ehRotaPublica('/auth/confirmar')).toBe(true)
    expect(ehRotaPublica('/')).toBe(false)
    expect(ehRotaPublica('/admin/usuarios')).toBe(false)
    expect(ehRotaPublica('/entrarx')).toBe(false)
  })

  it('reconhece a página de definir senha', () => {
    expect(ehRotaDeSenha('/definir-senha')).toBe(true)
    expect(ehRotaDeSenha('/')).toBe(false)
  })

  it('só aceita destinos internos depois do login', () => {
    expect(destinoSeguro('/admin/usuarios')).toBe('/admin/usuarios')
    expect(destinoSeguro('https://site-malicioso.com')).toBe('/')
    expect(destinoSeguro('//site-malicioso.com')).toBe('/')
    expect(destinoSeguro('/\\site-malicioso.com')).toBe('/')
    expect(destinoSeguro('/entrar')).toBe('/')
    expect(destinoSeguro(null)).toBe('/')
  })

  it('monta o link de convite apontando para o próprio sistema', () => {
    const link = montarLinkConfirmacao('https://bussolauniforte.vercel.app', 'abc123', 'invite')
    expect(link).toBe(
      'https://bussolauniforte.vercel.app/auth/confirmar?token_hash=abc123&type=invite',
    )
  })
})
