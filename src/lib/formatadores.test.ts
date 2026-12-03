import { describe, expect, it } from 'vitest'
import { formatarData, formatarDataHora, formatarMoeda } from './formatadores'

describe('formatadores', () => {
  it('formata valores em reais', () => {
    expect(formatarMoeda(1234.5)).toBe('R$ 1.234,50')
    expect(formatarMoeda(0)).toBe('R$ 0,00')
  })

  it('formata datas em dd/mm/aaaa no horário de Brasília', () => {
    // 02h UTC do dia 03 ainda é dia 02 em Brasília.
    expect(formatarData('2026-12-03T02:00:00Z')).toBe('02/12/2026')
  })

  it('não volta um dia em datas sem hora', () => {
    expect(formatarData('2026-01-05')).toBe('05/01/2026')
  })

  it('formata data e hora', () => {
    expect(formatarDataHora('2026-12-02T13:30:00Z')).toBe('02/12/2026 10:30')
  })
})
