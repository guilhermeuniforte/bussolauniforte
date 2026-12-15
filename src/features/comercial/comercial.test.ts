import { describe, expect, it } from 'vitest'
import {
  cotacaoSchema,
  etapaOportunidadeSchema,
  oportunidadeSchema,
  prospectSchema,
  regraSchema,
  textoFollowUp,
  totaisFunil,
} from './esquemas'
import { intervaloPeriodo } from './periodo'

const U = '11111111-1111-4111-8111-111111111111'
const V = '22222222-2222-4222-8222-222222222222'

describe('oportunidade', () => {
  it('aceita os campos do formulário em formato brasileiro', () => {
    const r = oportunidadeSchema.parse({
      cliente_id: U,
      corretor_id: V,
      ramo_id: '',
      tipo: 'seguro_novo',
      titulo: ' Frota ',
      valor_estimado: 'R$ 12.345,67',
      corretor2_id: V,
      corretor3_id: U,
      data_prevista: '31/12/2026',
      proximo_contato: '',
      origem: 'indicacao',
      observacoes: '',
    })
    expect(r).toMatchObject({
      ramo_id: null,
      titulo: 'Frota',
      valor_estimado: 12345.67,
      corretor2_id: U,
      corretor3_id: null,
      data_prevista: '2026-12-31',
      proximo_contato: null,
      observacoes: null,
    })
  })

  it('recusa data inválida e oportunidade sem o corretor 1', () => {
    const r = oportunidadeSchema.safeParse({
      corretor_id: V,
      tipo: 'endosso',
      data_prevista: '31/02/2026',
    })
    expect(r.success).toBe(false)
    expect(oportunidadeSchema.safeParse({ corretor_id: '', tipo: 'endosso' }).success).toBe(false)
  })

  it('corretor 2 e 3 não repetem o 1 e o 3 sobe quando falta o 2', () => {
    const r = oportunidadeSchema.parse({
      corretor_id: V,
      corretor2_id: '',
      corretor3_id: U,
      tipo: 'endosso',
    })
    expect(r).toMatchObject({ corretor_id: V, corretor2_id: U, corretor3_id: null })
  })

  it('prospect precisa de nome e aceita e-mail vazio', () => {
    expect(prospectSchema.safeParse({ tipo: 'pj', nome: 'A' }).success).toBe(false)
    expect(
      prospectSchema.parse({ tipo: 'pf', nome: 'Ana Souza', telefone: '', email: '' }),
    ).toMatchObject({
      telefone: null,
      email: null,
    })
  })

  it('perda exige motivo', () => {
    expect(etapaOportunidadeSchema.safeParse({ id: U, etapa: 'perdida' }).success).toBe(false)
    expect(
      etapaOportunidadeSchema.safeParse({ id: U, etapa: 'perdida', motivo_perda: 'preco' }).success,
    ).toBe(true)
    expect(etapaOportunidadeSchema.safeParse({ id: U, etapa: 'negociacao' }).success).toBe(true)
  })
})

describe('cotação', () => {
  const base = {
    oportunidade_id: U,
    seguradora_id: V,
    status: 'recebida',
    premio_total: '1.200,00',
  }

  it('precisa estar ligada a uma oportunidade OU a uma renovação', () => {
    expect(cotacaoSchema.safeParse(base).success).toBe(true)
    expect(cotacaoSchema.safeParse({ ...base, oportunidade_id: '' }).success).toBe(false)
    expect(cotacaoSchema.safeParse({ ...base, renovacao_id: U }).success).toBe(false)
  })

  it('recebida ou escolhida exige o prêmio total', () => {
    expect(cotacaoSchema.safeParse({ ...base, premio_total: '' }).success).toBe(false)
    expect(
      cotacaoSchema.safeParse({ ...base, status: 'solicitada', premio_total: '' }).success,
    ).toBe(true)
  })

  it('líquido não pode passar do total e parcelas vão até 24', () => {
    expect(cotacaoSchema.safeParse({ ...base, premio_liquido: '1.500,00' }).success).toBe(false)
    expect(cotacaoSchema.safeParse({ ...base, qtd_parcelas: '25' }).success).toBe(false)
    expect(
      cotacaoSchema.parse({ ...base, qtd_parcelas: '10', percentual_comissao: '15,5' }),
    ).toMatchObject({
      qtd_parcelas: 10,
      percentual_comissao: 15.5,
      premio_total: 1200,
    })
  })
})

describe('regra de venda cruzada', () => {
  it('exige nome e ramo sugerido', () => {
    expect(
      regraSchema.safeParse({
        nome: 'ab',
        tem_ramos: [],
        nao_tem_ramos: [],
        tipo_cliente: '',
        ramo_sugerido_id: V,
        ativo: true,
      }).success,
    ).toBe(false)
    expect(
      regraSchema.parse({
        nome: 'Auto sem residencial',
        tem_ramos: [U],
        nao_tem_ramos: [],
        tipo_cliente: '',
        ramo_sugerido_id: V,
        ativo: true,
      }).tipo_cliente,
    ).toBeNull()
  })
})

describe('totais do funil', () => {
  it('soma por etapa e pondera só as abertas', () => {
    const { porEtapa, ponderado } = totaisFunil([
      { etapa: 'cotacao', valor: 1000, probabilidade: 50 },
      { etapa: 'cotacao', valor: 500, probabilidade: null },
      { etapa: 'ganha', valor: 9000, probabilidade: 100 },
      { etapa: 'negociacao', valor: null, probabilidade: 80 },
    ])
    expect(porEtapa.get('cotacao')).toEqual({ qtd: 2, valor: 1500 })
    expect(porEtapa.get('ganha')).toEqual({ qtd: 1, valor: 9000 })
    expect(ponderado).toBe(500)
  })
})

describe('follow-up', () => {
  it('descreve hoje, amanhã, atraso e futuro', () => {
    expect(textoFollowUp(null, '2026-12-04')).toBeNull()
    expect(textoFollowUp('2026-12-04', '2026-12-04')).toBe('Contato hoje')
    expect(textoFollowUp('2026-12-05', '2026-12-04')).toBe('Contato amanhã')
    expect(textoFollowUp('2026-12-02', '2026-12-04')).toBe('Contato atrasado há 2 dia(s)')
    expect(textoFollowUp('2026-12-10', '2026-12-04')).toBe('Contato em 6 dias')
  })
})

describe('período dos indicadores', () => {
  const base = new Date('2026-12-04T15:00:00Z')
  it('calcula os intervalos no fuso de São Paulo', () => {
    expect(intervaloPeriodo(undefined, base)).toEqual({ inicio: '2026-12-01', fim: '2026-12-04' })
    expect(intervaloPeriodo('ano', base)).toEqual({ inicio: '2026-01-01', fim: '2026-12-04' })
    expect(intervaloPeriodo('90d', base).inicio).toBe('2026-09-06')
  })
  it('perto da meia-noite UTC ainda é o dia anterior em São Paulo', () => {
    expect(intervaloPeriodo('mes', new Date('2027-01-01T02:00:00Z'))).toEqual({
      inicio: '2026-12-01',
      fim: '2026-12-31',
    })
  })
})
