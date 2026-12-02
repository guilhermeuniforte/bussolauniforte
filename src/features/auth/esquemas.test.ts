import { describe, expect, it } from 'vitest'
import { definirSenhaSchema, entrarSchema, errosPorCampo, mensagemErroLogin } from './esquemas'

describe('validação do login', () => {
  it('normaliza o e-mail', () => {
    const r = entrarSchema.parse({ email: ' Guilherme@UniforteSeguros.com.br ', senha: 'x' })
    expect(r.email).toBe('guilherme@uniforteseguros.com.br')
  })

  it('exige e-mail válido e senha', () => {
    const r = entrarSchema.safeParse({ email: 'nao-e-email', senha: '' })
    expect(r.success).toBe(false)
    if (!r.success) {
      expect(errosPorCampo(r.error)).toEqual({
        email: 'Informe um e-mail válido.',
        senha: 'Informe a senha.',
      })
    }
  })
})

describe('definir senha', () => {
  it('aceita senha forte e igual à confirmação', () => {
    expect(
      definirSenhaSchema.safeParse({ senha: 'bussola2026', confirmacao: 'bussola2026' }).success,
    ).toBe(true)
  })

  it('recusa senha curta, sem número ou diferente da confirmação', () => {
    expect(definirSenhaSchema.safeParse({ senha: 'curta1', confirmacao: 'curta1' }).success).toBe(
      false,
    )
    expect(
      definirSenhaSchema.safeParse({ senha: 'semnumeroaqui', confirmacao: 'semnumeroaqui' })
        .success,
    ).toBe(false)
    const r = definirSenhaSchema.safeParse({ senha: 'bussola2026', confirmacao: 'bussola2027' })
    expect(r.success).toBe(false)
    if (!r.success) expect(errosPorCampo(r.error).confirmacao).toBe('As senhas não são iguais.')
  })
})

describe('mensagens de erro do login', () => {
  it('explica usuário desativado e não revela se o e-mail existe', () => {
    expect(mensagemErroLogin('user_banned')).toMatch(/desativado/)
    expect(mensagemErroLogin('invalid_credentials')).toBe('E-mail ou senha incorretos.')
    expect(mensagemErroLogin(undefined)).toBe('E-mail ou senha incorretos.')
  })
})
