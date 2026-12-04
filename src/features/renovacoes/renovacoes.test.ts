import { describe, expect, it } from 'vitest'
import {
  deslocarMes,
  etapaSchema,
  mesParaData,
  nomeMes,
  observacoesSchema,
  textoPrazo,
  tomPrazo,
} from './esquemas'

const id = '10000000-0000-4000-8000-000000000001'

describe('renovações', () => {
  it('exige o motivo quando a renovação é perdida', () => {
    expect(etapaSchema.safeParse({ id, etapa: 'perdida' }).success).toBe(false)
    expect(etapaSchema.parse({ id, etapa: 'perdida', motivo_perda: 'preco' })).toMatchObject({
      etapa: 'perdida',
      motivo_perda: 'preco',
    })
  })

  it('limpa o motivo nas outras etapas e recusa etapa inválida', () => {
    expect(etapaSchema.parse({ id, etapa: 'em_cotacao', motivo_perda: 'preco' }).motivo_perda).toBe(
      null,
    )
    expect(etapaSchema.safeParse({ id, etapa: 'arquivada' }).success).toBe(false)
  })

  it('observações vazias viram nulo', () => {
    expect(observacoesSchema.parse({ id, observacoes: '   ' }).observacoes).toBeNull()
  })

  it('descreve o prazo em português', () => {
    expect(textoPrazo(0)).toBe('Vence hoje')
    expect(textoPrazo(1)).toBe('Vence amanhã')
    expect(textoPrazo(30)).toBe('Vence em 30 dias')
    expect(textoPrazo(-1)).toBe('Venceu ontem')
    expect(textoPrazo(-5)).toBe('Venceu há 5 dias')
  })

  it('pinta o prazo só nas renovações em andamento', () => {
    expect(tomPrazo(-2, 'a_iniciar')).toBe('erro')
    expect(tomPrazo(7, 'em_cotacao')).toBe('atencao')
    expect(tomPrazo(40, 'proposta_enviada')).toBe('neutro')
    expect(tomPrazo(-2, 'renovada')).toBe('neutro')
  })

  it('navega entre meses e escreve o nome do mês', () => {
    expect(deslocarMes('2026-12', 1)).toBe('2027-01')
    expect(deslocarMes('2026-01', -1)).toBe('2025-12')
    expect(nomeMes('2026-12')).toBe('Dezembro de 2026')
    expect(mesParaData('2026-12')).toBe('2026-12-01')
    expect(mesParaData('2026-13')).toBeNull()
    expect(mesParaData(null)).toBeNull()
  })
})
