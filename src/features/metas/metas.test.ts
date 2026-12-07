import { describe, expect, it } from 'vitest'
import { agruparMetas, intervaloMeta, lancamentoSchema, metaSchema, situacaoMeta } from './esquemas'

describe('intervaloMeta', () => {
  it('calcula os períodos padrão a partir de hoje', () => {
    expect(intervaloMeta('mes', '2026-02-10')).toEqual({ inicio: '2026-02-01', fim: '2026-02-28' })
    expect(intervaloMeta('proximo_mes', '2026-12-07')).toEqual({
      inicio: '2027-01-01',
      fim: '2027-01-31',
    })
    expect(intervaloMeta('trimestre', '2026-11-15')).toEqual({
      inicio: '2026-10-01',
      fim: '2026-12-31',
    })
    expect(intervaloMeta('semestre', '2026-03-01')).toEqual({
      inicio: '2026-01-01',
      fim: '2026-06-30',
    })
    expect(intervaloMeta('ano', '2026-07-01')).toEqual({ inicio: '2026-01-01', fim: '2026-12-31' })
  })
})

describe('situacaoMeta', () => {
  const base = {
    valor_alvo: 100,
    inicio: '2026-12-01',
    fim: '2026-12-10',
    hoje: '2026-12-05',
    esperado_hoje: 50,
  }
  it('no ritmo, atrás e atingida', () => {
    expect(situacaoMeta({ ...base, realizado: 60 }).rotulo).toBe('No ritmo')
    expect(situacaoMeta({ ...base, realizado: 45 }).rotulo).toBe('Um pouco atrás')
    expect(situacaoMeta({ ...base, realizado: 10 }).rotulo).toBe('Atrás do ritmo')
    expect(situacaoMeta({ ...base, realizado: 100 }).rotulo).toBe('Atingida')
  })
  it('projeta o fim no ritmo atual', () => {
    expect(situacaoMeta({ ...base, realizado: 30 }).projecao).toBe(60)
  })
  it('encerrada sem bater e ainda não começou', () => {
    expect(situacaoMeta({ ...base, realizado: 30, hoje: '2026-12-11' }).rotulo).toBe('Não atingida')
    expect(situacaoMeta({ ...base, realizado: 0, hoje: '2026-11-30' }).rotulo).toBe(
      'Ainda não começou',
    )
  })
})

describe('metaSchema', () => {
  const ok = {
    usuario_id: '',
    titulo: '',
    indicador: 'comissao_prevista',
    inicio: '01/12/2026',
    fim: '31/12/2026',
    valor_alvo: 'R$ 10.000,00',
    observacoes: '',
  }
  it('aceita meta da equipe com valor em reais', () => {
    const r = metaSchema.parse(ok)
    expect(r).toMatchObject({
      usuario_id: null,
      inicio: '2026-12-01',
      fim: '2026-12-31',
      valor_alvo: 10000,
    })
  })
  it('aceita quantidade simples', () => {
    expect(
      metaSchema.parse({ ...ok, indicador: 'apolices_novas', valor_alvo: '12' }).valor_alvo,
    ).toBe(12)
  })
  it('recusa alvo zero, fim antes do início e período maior que um ano', () => {
    expect(metaSchema.safeParse({ ...ok, valor_alvo: '0' }).success).toBe(false)
    expect(metaSchema.safeParse({ ...ok, fim: '30/11/2026' }).success).toBe(false)
    expect(metaSchema.safeParse({ ...ok, fim: '31/12/2027' }).success).toBe(false)
  })
})

describe('lancamentoSchema', () => {
  it('aceita negativo (correção) e recusa zero', () => {
    const id = '00000000-0000-4000-8000-000000000001'
    expect(lancamentoSchema.parse({ meta_id: id, data: '07/12/2026', valor: '-1' }).valor).toBe(-1)
    expect(
      lancamentoSchema.safeParse({ meta_id: id, data: '07/12/2026', valor: '0' }).success,
    ).toBe(false)
  })
})

describe('agruparMetas', () => {
  it('equipe primeiro, depois quem está logado, depois os demais em ordem alfabética', () => {
    const g = agruparMetas(
      [
        { usuario_id: 'z', usuario: 'Zeca' },
        { usuario_id: 'eu', usuario: 'Marco' },
        { usuario_id: null, usuario: 'Equipe' },
        { usuario_id: 'a', usuario: 'Ana' },
        { usuario_id: 'z', usuario: 'Zeca' },
      ],
      'eu',
    )
    expect(g.map((x) => x.titulo)).toEqual(['Equipe', 'Marco', 'Ana', 'Zeca'])
    expect(g[3]!.metas).toHaveLength(2)
  })
})
