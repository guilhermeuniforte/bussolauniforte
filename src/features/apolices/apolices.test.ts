import { describe, expect, it } from 'vitest'
import {
  apoliceSchema,
  averbacaoSchema,
  calcularSituacao,
  competenciaSchema,
  dividirComissao,
  endossoSchema,
  fimSugerido,
  premioTotal,
  valorIof,
} from './esquemas'

const id = (n: number) => `${n}0000000-0000-4000-8000-000000000001`
const base = {
  cliente_id: id(1),
  seguradora_id: id(2),
  ramo_id: id(3),
  tipo: 'individual',
  inicio_vigencia: '10/01/2026',
  fim_vigencia: '10/01/2027',
  premio_liquido: 'R$ 1.000,00',
  percentual_iof: '7,38',
  percentual_comissao: '20',
  percentual_parceiro: '40',
  corretores: JSON.stringify([{ corretor_id: id(4), percentual: 60 }]),
}

describe('apólice', () => {
  it('aceita 60% corretor + 40% Uniforte e converte datas e valores', () => {
    const a = apoliceSchema.parse(base)
    expect(a).toMatchObject({
      inicio_vigencia: '2026-01-10',
      premio_liquido: 1000,
      percentual_iof: 7.38,
      iof: 73.8,
      percentual_parceiro: 40,
    })
  })

  it('recusa divisão que não soma 100% e corretor repetido', () => {
    const r = apoliceSchema.safeParse({
      ...base,
      corretores: JSON.stringify([{ corretor_id: id(4), percentual: 50 }]),
    })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].message).toContain('hoje soma 90%')
    const dup = apoliceSchema.safeParse({
      ...base,
      corretores: JSON.stringify([
        { corretor_id: id(4), percentual: 30 },
        { corretor_id: id(4), percentual: 30 },
      ]),
    })
    expect(dup.success).toBe(false)
  })

  it('recusa fim de vigência antes do início', () => {
    expect(apoliceSchema.safeParse({ ...base, fim_vigencia: '01/01/2026' }).success).toBe(false)
  })

  it('soma o prêmio total e divide a comissão sobre o líquido', () => {
    expect(
      premioTotal({
        premio_liquido: 1000,
        iof: valorIof(1000, 7.38),
        outros_adicionais: 26.2,
      }),
    ).toBe(1100)
    const d = dividirComissao(1000, 20, 40, [
      { id: 'g', percentual: 30 },
      { id: 'f', percentual: 30 },
    ])
    expect(d).toEqual({
      total: 200,
      parceiro: 80,
      corretores: [
        { id: 'g', valor: 60 },
        { id: 'f', valor: 60 },
      ],
    })
  })

  it('ajusta os centavos no primeiro corretor', () => {
    const d = dividirComissao(100, 10, 40, [
      { id: 'a', percentual: 20 },
      { id: 'b', percentual: 20 },
      { id: 'c', percentual: 20 },
    ])
    expect(d.parceiro + d.corretores.reduce((s, c) => s + c.valor, 0)).toBeCloseTo(10, 2)
  })

  it('calcula a situação pela data (igual ao banco)', () => {
    const a = {
      cancelada_em: null,
      numero_apolice: 'X',
      emitida_em: null,
      inicio_vigencia: '2026-01-01',
      fim_vigencia: '2026-12-31',
    }
    expect(calcularSituacao(a, false, '2025-12-31')).toBe('emitida')
    expect(calcularSituacao(a, false, '2026-06-01')).toBe('vigente')
    expect(calcularSituacao(a, false, '2027-01-01')).toBe('vencida')
    expect(calcularSituacao(a, true, '2027-01-01')).toBe('renovada')
    expect(calcularSituacao({ ...a, numero_apolice: null }, false, '2026-06-01')).toBe('proposta')
    expect(calcularSituacao({ ...a, cancelada_em: '2026-03-01' }, false, '2026-06-01')).toBe(
      'cancelada',
    )
  })

  it('sugere um ano de vigência', () => {
    expect(fimSugerido('2026-03-15')).toBe('2027-03-15')
  })
})

describe('endosso e averbação', () => {
  it('substituição de veículo guarda o item antigo e o novo nas mudanças', () => {
    const e = endossoSchema.parse({
      apolice_id: id(1),
      tipo: 'substituicao_veiculo',
      status: 'emitido',
      item_id: id(5),
      novo_bem_id: id(6),
      premio_endosso: '-R$ 50,00',
    })
    expect(e.mudancas).toEqual({ item_id: id(5), novo_item: { bem_id: id(6), descricao: '' } })
    expect(e.premio_endosso).toBe(-50)
    expect(e.percentual_comissao).toBeNull()
  })

  it('exige o item na exclusão e o novo fim na alteração de vigência', () => {
    expect(
      endossoSchema.safeParse({ apolice_id: id(1), tipo: 'exclusao_item', status: 'solicitado' })
        .success,
    ).toBe(false)
    expect(
      endossoSchema.safeParse({
        apolice_id: id(1),
        tipo: 'alteracao_vigencia',
        status: 'solicitado',
      }).success,
    ).toBe(false)
  })

  it('competência mm/aaaa vira o primeiro dia do mês', () => {
    expect(competenciaSchema.parse('11/2026')).toBe('2026-11-01')
    expect(competenciaSchema.safeParse('13/2026').success).toBe(false)
  })

  it('averbação lê prêmio e IOF em reais', () => {
    const a = averbacaoSchema.parse({
      apolice_id: id(1),
      competencia: '11/2026',
      premio_liquido: 'R$ 100,00',
      iof: 'R$ 7,38',
      status: 'faturada',
      percentual_comissao: '20',
    })
    expect(a).toMatchObject({
      premio_liquido: 100,
      iof: 7.38,
      competencia: '2026-11-01',
      percentual_comissao: 20,
    })
  })
})
