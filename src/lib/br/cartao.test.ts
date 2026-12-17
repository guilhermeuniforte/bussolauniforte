import { describe, expect, it } from 'vitest'
import { mascararCartao } from './cartao'

describe('mascararCartao', () => {
  it('mascara cartão agrupado de 4 em 4', () => {
    expect(mascararCartao('Número: 4111 1111 1111 1234 VALIDADE: 07/32')).toBe(
      'Número: **** **** **** 1234 VALIDADE: 07/32',
    )
  })
  it('mascara 16 dígitos seguidos quando o texto fala de cartão', () => {
    expect(mascararCartao('cartão de crédito 4111111111111234')).toBe(
      'cartão de crédito ************1234',
    )
  })
  it('não mexe em número de apólice', () => {
    expect(mascararCartao('Apólice 1035005029119 renovada')).toBe('Apólice 1035005029119 renovada')
    expect(mascararCartao('Apólice 5177202681400146')).toBe('Apólice 5177202681400146')
  })
  it('mascara o código de segurança', () => {
    expect(mascararCartao('CVV: 123')).toBe('CVV: ***')
  })
})
