import { describe, expect, it } from 'vitest'
import { filtrarTelefones, linkLigar, ordenarTelefones, telefoneUtilSchema } from './esquemas'
import { interpretar } from '@/features/jarvis/interpretar'

const base = { seguradora_id: null, nome: null, ordem: 0 }
const lista = [
  {
    ...base,
    id: '1',
    descricao: 'Sinistro de transporte/carga – atendimento 24h Uniforte',
    numero: '0800-770-9400',
    seguradora: null,
  },
  {
    ...base,
    id: '2',
    descricao: 'Assistência 24h auto',
    numero: '0800-727-0800',
    seguradora: 'PORTO SEGURO',
    ordem: 1,
  },
  {
    ...base,
    id: '3',
    descricao: 'Guincho',
    numero: '4004-1234',
    seguradora: 'PORTO SEGURO',
    ordem: 2,
  },
  {
    ...base,
    id: '4',
    nome: 'Andre',
    descricao: 'Prevenção de perdas',
    numero: '(11) 3333-4444',
    seguradora: null,
  },
]

describe('telefones úteis (Módulo 31)', () => {
  it('valida e formata o número no esquema', () => {
    const ok = telefoneUtilSchema.safeParse({
      seguradora_id: '',
      nome: '',
      descricao: 'Sinistro',
      numero: '08007709400',
      ordem: '',
    })
    expect(ok.success && ok.data.numero).toBe('0800-770-9400')
    expect(ok.success && ok.data.seguradora_id).toBeNull()
    const ruim = telefoneUtilSchema.safeParse({ descricao: 'X', numero: '123' })
    expect(ruim.success).toBe(false)
  })
  it('monta o link de ligar', () => {
    expect(linkLigar('0800-770-9400')).toBe('tel:08007709400')
    expect(linkLigar('4004-1234')).toBe('tel:40041234')
    expect(linkLigar('(11) 3333-4444')).toBe('tel:+551133334444')
  })
  it('ordena pela ordem e busca por seguradora, descrição e nome', () => {
    expect(ordenarTelefones(lista).map((t) => t.id)).toEqual(['4', '1', '2', '3'])
    expect(filtrarTelefones(lista, 'porto').map((t) => t.id)).toEqual(['2', '3'])
    expect(filtrarTelefones(lista, 'sinistro carga').map((t) => t.id)).toEqual(['1'])
    expect(filtrarTelefones(lista, 'prevencao').map((t) => t.id)).toEqual(['4'])
  })
  it('Jarvis entende pedidos de telefone', () => {
    expect(interpretar('Qual o 0800 da Porto?')).toEqual({ tipo: 'telefones', termo: 'porto' })
    expect(interpretar('telefone de sinistro de carga')).toEqual({
      tipo: 'telefones',
      termo: 'sinistro carga',
    })
    expect(interpretar('guincho da Allianz')).toEqual({
      tipo: 'telefones',
      termo: 'guincho allianz',
    })
    expect(interpretar('apólices vencendo este mês').tipo).toBe('vencimentos')
  })
})
