import { describe, expect, it } from 'vitest'
import { faixaAtraso, linkWhatsapp, totaisInadimplentes, type Inadimplente } from './inadimplentes'
import { parcelaAberta, STATUS_PARCELA } from './esquemas'

const l = (dias: number, valor: number, parcelas = 1): Inadimplente => ({
  cliente_id: String(dias),
  cliente_nome: 'X',
  documento: null,
  telefone: null,
  whatsapp: null,
  email: null,
  corretor_nome: null,
  parcelas,
  valor,
  desde: '2026-10-01',
  dias_atraso: dias,
  apolices: ['1'],
  ultimo_pagamento: null,
})

describe('inadimplentes e parcelas sem informação (Módulo 33)', () => {
  it('faixas de atraso', () => {
    expect([5, 15, 16, 30, 31, 60, 61].map(faixaAtraso)).toEqual([
      'Até 15 dias',
      'Até 15 dias',
      '16 a 30 dias',
      '16 a 30 dias',
      '31 a 60 dias',
      '31 a 60 dias',
      'Mais de 60 dias',
    ])
  })
  it('totais', () => {
    expect(totaisInadimplentes([l(10, 100.1, 2), l(45, 200.2)])).toEqual({
      clientes: 2,
      parcelas: 3,
      valor: 300.3,
      maiorAtraso: 45,
      maisDe30: 1,
    })
  })
  it('link de WhatsApp só com DDD', () => {
    expect(linkWhatsapp('(31) 98888-7777')).toBe('https://wa.me/5531988887777')
    expect(linkWhatsapp('8888-7777')).toBeNull()
  })
  it('sem informação é parcela em aberto, com rótulo próprio', () => {
    expect(parcelaAberta('sem_informacao')).toBe(true)
    expect(parcelaAberta('paga')).toBe(false)
    expect(STATUS_PARCELA.sem_informacao).toBe('Sem informação')
  })
})
