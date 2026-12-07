import { describe, expect, it } from 'vitest'
import { gerarCsv, totais } from './opcoes'

const linhas = [
  { chave: 'a', rotulo: 'Auto', quantidade: 2, valor_a: 1500.5, valor_b: 180 },
  { chave: 'b', rotulo: 'Vida; Grupo', quantidade: 1, valor_a: 1000, valor_b: 120.25 },
]

describe('relatórios', () => {
  it('soma os totais', () => {
    expect(totais(linhas)).toEqual({ quantidade: 3, valor_a: 2500.5, valor_b: 300.25 })
  })
  it('gera CSV para o Excel em português (ponto e vírgula, vírgula decimal, linha de total)', () => {
    const csv = gerarCsv('producao', 'ramo', linhas).split('\r\n')
    expect(csv[0]).toBe('﻿Ramo;Apólices;Prêmio líquido;Comissão da corretora')
    expect(csv[1]).toBe('Auto;2;1500,50;180,00')
    expect(csv[2]).toBe('"Vida; Grupo";1;1000,00;120,25')
    expect(csv[3]).toBe('Total;3;2500,50;300,25')
  })
  it('comissões usam as colunas previsto × recebido', () => {
    expect(gerarCsv('comissoes', 'mes', []).split('\r\n')[0]).toBe(
      '﻿Mês;Lançamentos;Previsto;Recebido',
    )
  })
})
