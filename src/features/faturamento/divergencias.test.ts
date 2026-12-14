import { describe, expect, it } from 'vitest'
import { resumoDivergencias, textoVariacao, type FaturaDivergente } from './divergencias'
import { interpretar } from '@/features/jarvis/interpretar'

const f = (
  id: string,
  cliente: string,
  divergencia: string,
  conferida = false,
): FaturaDivergente => ({
  id,
  apolice_id: 'a',
  cliente_id: cliente,
  cliente_nome: cliente,
  numero_apolice: '1',
  seguradora: 'S',
  ramo: 'RCTR-C',
  competencia: '2026-10-01',
  valor: 2500,
  referencia: 13000,
  divergencia,
  variacao: -81,
  historico: [],
  email_link: null,
  conferida_em: conferida ? '2026-12-14T10:00:00Z' : null,
  conferida_por: null,
  observacao: null,
})

describe('faturas fora do padrão (Módulo 34)', () => {
  it('texto da variação', () => {
    expect(textoVariacao({ variacao: -81, divergencia: 'abaixo' })).toBe('-81%')
    expect(textoVariacao({ variacao: 230, divergencia: 'acima' })).toBe('+230%')
    expect(textoVariacao({ variacao: null, divergencia: 'abaixo' })).toBe('Bem abaixo')
  })
  it('resumo conta só as não conferidas', () => {
    expect(
      resumoDivergencias([
        f('1', 'A', 'abaixo'),
        f('2', 'A', 'acima'),
        f('3', 'B', 'abaixo', true),
      ]),
    ).toEqual({
      pendentes: 2,
      abaixo: 1,
      acima: 1,
      clientes: 1,
    })
  })
  it('Jarvis entende a pergunta', () => {
    expect(interpretar('tem fatura fora do padrão?')).toEqual({ tipo: 'divergencias' })
    expect(interpretar('divergências de faturamento')).toEqual({ tipo: 'divergencias' })
  })
})
