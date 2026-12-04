import { describe, expect, it } from 'vitest'
import {
  comissaoPrevista,
  etapasDaModalidade,
  instituicaoSchema,
  operacaoSchema,
  parcelaConsorcio,
  parcelaPrice,
  produtoFinanceiroSchema,
} from './esquemas'

const U = '11111111-1111-4111-8111-111111111111'
const V = '22222222-2222-4222-8222-222222222222'
const W = '33333333-3333-4333-8333-333333333333'

const base = {
  cliente_id: U,
  produto_id: V,
  etapa: 'simulacao',
  base_comissao: 'carta',
  recebimento: 'via_uniforte',
  percentual_parceiro: '40',
  corretores: JSON.stringify([{ corretor_id: W, percentual: 60 }]),
}

describe('cadastros', () => {
  it('instituição limpa o CNPJ e aceita campos vazios', () => {
    const r = instituicaoSchema.parse({
      nome: 'Banco X',
      tipo: 'banco',
      cnpj: '12.ABC.345/01DE-35',
      contato_email: '',
      ativa: 'on',
    })
    expect(r).toMatchObject({
      cnpj: '12ABC34501DE35',
      contato_email: null,
      ativa: true,
      site: null,
    })
    expect(
      instituicaoSchema.safeParse({ nome: 'Banco X', tipo: 'banco', cnpj: '123' }).success,
    ).toBe(false)
  })

  it('produto aceita percentual com vírgula e meses padrão 1', () => {
    const r = produtoFinanceiroSchema.parse({
      instituicao_id: U,
      nome: 'Consórcio Imóvel',
      modalidade: 'consorcio',
      base_comissao: 'carta',
      percentual_comissao: '0,75',
      meses_comissao: '',
      recebimento: 'via_uniforte',
    })
    expect(r).toMatchObject({
      percentual_comissao: 0.75,
      meses_comissao: 1,
      ativo: false,
      bem: null,
    })
  })
})

describe('operação', () => {
  it('aceita valores em reais e datas brasileiras', () => {
    const r = operacaoSchema.parse({
      ...base,
      valor_carta: 'R$ 300.000,00',
      prazo_meses: '180',
      taxa: '18,5',
      data_contratacao: '10/12/2026',
      percentual_comissao: '3',
    })
    expect(r).toMatchObject({
      valor_carta: 300000,
      prazo_meses: 180,
      taxa: 18.5,
      data_contratacao: '2026-12-10',
      percentual_comissao: 3,
    })
    expect(r.corretores).toEqual([{ corretor_id: W, percentual: 60 }])
  })

  it('corretores + parceiro precisam somar 100%', () => {
    const r = operacaoSchema.safeParse({ ...base, percentual_parceiro: '30' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].message).toContain('hoje soma 90%')
  })

  it('recusada ou cancelada exige motivo', () => {
    expect(operacaoSchema.safeParse({ ...base, etapa: 'cancelada' }).success).toBe(false)
    expect(
      operacaoSchema.safeParse({ ...base, etapa: 'cancelada', motivo: 'Desistiu' }).success,
    ).toBe(true)
  })

  it('liberada sobre o liberado exige o valor liberado; contratada sobre a carta exige a carta', () => {
    expect(
      operacaoSchema.safeParse({ ...base, base_comissao: 'liberado', etapa: 'liberada' }).success,
    ).toBe(false)
    expect(operacaoSchema.safeParse({ ...base, etapa: 'contratada' }).success).toBe(false)
    expect(
      operacaoSchema.safeParse({ ...base, etapa: 'contratada', valor_carta: '100.000,00' }).success,
    ).toBe(true)
  })

  it('consórcio tem contemplação; crédito tem análise e liberação', () => {
    expect(etapasDaModalidade('consorcio')).toContain('contemplada')
    expect(etapasDaModalidade('consorcio')).not.toContain('liberada')
    expect(etapasDaModalidade('credito_garantia_imovel')).toEqual(
      expect.arrayContaining(['em_analise', 'liberada', 'recusada']),
    )
  })
})

describe('cálculos', () => {
  it('comissão sobre a carta ou sobre o liberado, com a parte do parceiro', () => {
    expect(
      comissaoPrevista({
        base_comissao: 'carta',
        valor_carta: 300000,
        valor_liberado: null,
        percentual_comissao: 3,
        percentual_parceiro: 40,
      }),
    ).toEqual({
      base: 300000,
      bruto: 9000,
      corretora: 5400,
    })
    expect(
      comissaoPrevista({
        base_comissao: 'liberado',
        valor_carta: 300000,
        valor_liberado: 180000,
        percentual_comissao: 2,
      }).bruto,
    ).toBe(3600)
  })

  it('parcela do consórcio e pela tabela Price', () => {
    expect(parcelaConsorcio(300000, 18, 180)).toBe(1966.67)
    expect(parcelaPrice(100000, 1, 120)).toBe(1434.71)
    expect(parcelaPrice(12000, 0, 12)).toBe(1000)
    expect(parcelaPrice(0, 1, 12)).toBeNull()
  })
})
