import { describe, expect, it } from 'vitest'
import { motivoContemplacao, type CotaContemplacao } from './contemplacao'

const base: CotaContemplacao = {
  id: '1',
  cliente_nome: 'Ana',
  produto: 'Consórcio Automóvel',
  instituicao: 'PORTO CONSÓRCIO',
  grupo: null,
  cota: null,
  valor_carta: null,
  prazo_meses: 72,
  meses_pagos: 12,
  percentual_prazo: 16.7,
  proxima_assembleia: null,
  lance_percentual: null,
}

describe('cotas perto da contemplação (Módulo 42)', () => {
  const hoje = new Date('2026-12-15T12:00:00Z')
  it('assembleia marcada vem com o lance', () => {
    expect(
      motivoContemplacao(
        { ...base, proxima_assembleia: '2026-12-20', lance_percentual: 30.5 },
        hoje,
      ),
    ).toBe('Assembleia marcada com lance de 30,5%')
    expect(motivoContemplacao({ ...base, proxima_assembleia: '2026-12-20' }, hoje)).toBe(
      'Assembleia marcada sem lance informado',
    )
  })
  it('sem assembleia futura, vale o prazo cumprido', () => {
    expect(motivoContemplacao({ ...base, proxima_assembleia: '2026-11-01' }, hoje)).toBe(
      'Pela parte do prazo cumprida',
    )
    expect(motivoContemplacao({ ...base, percentual_prazo: null }, hoje)).toMatch(/preencha/)
  })
})
