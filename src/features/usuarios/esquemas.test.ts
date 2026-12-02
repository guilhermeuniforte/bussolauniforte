import { describe, expect, it } from 'vitest'
import { conviteSchema, idUsuarioSchema } from './esquemas'

describe('convite de usuário', () => {
  it('normaliza nome e e-mail', () => {
    expect(
      conviteSchema.parse({ nome: '  Marco Túlio ', email: 'Marco.Tulio@UniforteSeguros.com.br' }),
    ).toEqual({
      nome: 'Marco Túlio',
      email: 'marco.tulio@uniforteseguros.com.br',
    })
  })

  it('exige nome e e-mail válidos', () => {
    expect(conviteSchema.safeParse({ nome: 'A', email: 'x@y.com' }).success).toBe(false)
    expect(conviteSchema.safeParse({ nome: 'Francisco', email: 'francisco' }).success).toBe(false)
  })

  it('só aceita id de usuário no formato certo', () => {
    expect(idUsuarioSchema.safeParse('00000000-0000-4000-8000-000000000000').success).toBe(true)
    expect(idUsuarioSchema.safeParse('1 or 1=1').success).toBe(false)
  })
})
