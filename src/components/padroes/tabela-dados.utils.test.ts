import { describe, expect, it } from 'vitest'
import { aplicarFiltros, filtrarPorBusca, gerarCsv, ordenar, paginar } from './tabela-dados.utils'

type Cliente = { nome: string; doc: string; status: string; premio: number }
const clientes: Cliente[] = [
  { nome: 'José Antônio', doc: '529.982.247-25', status: 'ativo', premio: 1200 },
  { nome: 'Ana Souza', doc: '11.222.333/0001-81', status: 'prospect', premio: 300 },
  { nome: 'Transportes Ávila', doc: '12.ABC.345/01DE-35', status: 'ativo', premio: 15000 },
]
const textos = (c: Cliente) => [c.nome, c.doc]
const valor = (c: Cliente, k: string) => c[k as keyof Cliente]

describe('tabela de dados', () => {
  it('busca sem acento e sem pontuação', () => {
    expect(filtrarPorBusca(clientes, 'jose antonio', textos)).toHaveLength(1)
    expect(filtrarPorBusca(clientes, 'AVILA', textos)[0].nome).toBe('Transportes Ávila')
    expect(filtrarPorBusca(clientes, '52998224725', textos)[0].nome).toBe('José Antônio')
    expect(filtrarPorBusca(clientes, '', textos)).toHaveLength(3)
  })

  it('aplica filtros combinados', () => {
    expect(
      aplicarFiltros(clientes, { status: 'ativo' }, (c, k) => String(valor(c, k))),
    ).toHaveLength(2)
    expect(aplicarFiltros(clientes, { status: '' }, (c, k) => String(valor(c, k)))).toHaveLength(3)
  })

  it('ordena números e textos em português', () => {
    expect(
      ordenar(clientes, { chave: 'premio', direcao: 'desc' }, valor).map((c) => c.premio),
    ).toEqual([15000, 1200, 300])
    expect(ordenar(clientes, { chave: 'nome', direcao: 'asc' }, valor)[0].nome).toBe('Ana Souza')
  })

  it('pagina sem passar do fim', () => {
    expect(paginar([1, 2, 3, 4, 5], 2, 2)).toEqual({ itens: [3, 4], pagina: 2, totalPaginas: 3 })
    expect(paginar([1, 2, 3], 9, 2).pagina).toBe(2)
    expect(paginar([], 1, 10).totalPaginas).toBe(1)
  })

  it('gera CSV para o Excel brasileiro e neutraliza fórmulas', () => {
    const csv = gerarCsv(
      [{ nome: 'Ana; "A"', obs: '=SOMA(A1)' }],
      [
        { titulo: 'Nome', valor: (l) => l.nome },
        { titulo: 'Obs', valor: (l) => l.obs },
      ],
    )
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('"Ana; ""A"""')
    expect(csv).toContain("'=SOMA(A1)")
  })
})
