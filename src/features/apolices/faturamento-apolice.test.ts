import { describe, expect, it } from 'vitest'
import { linhasDeFaturamento, totaisFaturamento } from './faturamento-apolice'

const av = (id: string, competencia: string, liq: number, iof: number) => ({
  id,
  competencia,
  premio_liquido: liq,
  iof,
  premio_total: liq + iof,
  percentual_comissao: null,
  vencimento: null,
  status: 'faturada',
})

describe('faturamento da apólice de transporte (Módulo 32)', () => {
  const linhas = linhasDeFaturamento({
    inicio: '2026-04-10',
    fim: '2027-04-10',
    hoje: '2026-12-12',
    percentualApolice: 25,
    faturas: [
      {
        id: 'f8',
        competencia: '2026-08-01',
        situacao: 'enviada',
        enviada_em: '2026-09-14T10:00:00Z',
        enviada_por_nome: null,
        valor: 1073.8,
        vencimento_boleto: '2026-09-30',
        email_link: null,
      },
      {
        id: 'f9',
        competencia: '2026-09-01',
        situacao: 'enviada',
        enviada_em: '2026-10-14T10:00:00Z',
        enviada_por_nome: null,
        valor: null,
        vencimento_boleto: null,
        email_link: null,
      },
      {
        id: 'f7',
        competencia: '2026-07-01',
        situacao: 'dispensada',
        enviada_em: null,
        enviada_por_nome: null,
        valor: null,
        vencimento_boleto: null,
        email_link: null,
      },
    ],
    averbacoes: [av('a8', '2026-08-01', 1000, 73.8), av('a10', '2026-10-01', 2000, 147.6)],
    parcelas: [
      {
        id: 'p8',
        averbacao_id: 'a8',
        status: 'paga',
        vencimento: '2026-09-30',
        valor: 1073.8,
        data_pagamento: '2026-09-29',
      },
      {
        id: 'p10',
        averbacao_id: 'a10',
        status: 'atrasada',
        vencimento: '2026-11-30',
        valor: 2147.6,
        data_pagamento: null,
      },
    ],
  })
  it('uma linha por mês de jun/26 (ou início) até o mês anterior, mais recente primeiro', () => {
    expect(linhas.map((l) => l.competencia)).toEqual([
      '2026-11-01',
      '2026-10-01',
      '2026-09-01',
      '2026-08-01',
      '2026-07-01',
      '2026-06-01',
    ])
  })
  it('situação: paga pela parcela, enviada pela fatura, pendente sem nada', () => {
    const s = Object.fromEntries(linhas.map((l) => [l.competencia, l.situacao]))
    expect(s).toMatchObject({
      '2026-11-01': 'pendente',
      '2026-10-01': 'enviada',
      '2026-09-01': 'enviada',
      '2026-08-01': 'paga',
      '2026-07-01': 'sem_movimento',
    })
  })
  it('comissão sobre o prêmio líquido com o % da apólice', () => {
    const ago = linhas.find((l) => l.competencia === '2026-08-01')!
    expect(ago.comissao).toBe(250)
    expect(ago.valor).toBe(1073.8)
    const t = totaisFaturamento(linhas)
    expect(t).toMatchObject({ comissao: 750, comissaoPaga: 250, aPagar: 2, pendentes: 2 })
  })
})
