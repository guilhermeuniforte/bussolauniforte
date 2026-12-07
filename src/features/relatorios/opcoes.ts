export const BASES = {
  producao: {
    rotulo: 'Produção',
    descricao: 'Apólices com início de vigência no período (novas e renovações).',
    colunaA: 'Prêmio líquido',
    colunaB: 'Comissão da corretora',
    quantidade: 'Apólices',
  },
  carteira: {
    rotulo: 'Carteira',
    descricao: 'Apólices vigentes no último dia do período.',
    colunaA: 'Prêmio líquido',
    colunaB: 'Comissão da corretora',
    quantidade: 'Apólices',
  },
  comissoes: {
    rotulo: 'Comissões',
    descricao: 'Comissões de seguros e crédito com competência no período: previsto × recebido.',
    colunaA: 'Previsto',
    colunaB: 'Recebido',
    quantidade: 'Lançamentos',
  },
} as const
export type Base = keyof typeof BASES

export const AGRUPAMENTOS = {
  mes: 'Mês',
  ramo: 'Ramo',
  seguradora: 'Seguradora',
  corretor: 'Corretor',
  tipo: 'Novo × renovação',
} as const
export type Agrupamento = keyof typeof AGRUPAMENTOS

export type LinhaRelatorio = {
  chave: string
  rotulo: string
  quantidade: number
  valor_a: number
  valor_b: number
}

/** Valor para planilha brasileira: vírgula decimal, sem separador de milhar. */
const numeroCsv = (v: number) => v.toFixed(2).replace('.', ',')
const textoCsv = (t: string) => (/[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t)

/** CSV com ponto e vírgula (abre direto no Excel em português). */
export function gerarCsv(base: Base, agrupar: Agrupamento, linhas: LinhaRelatorio[]) {
  const b = BASES[base]
  const cab = [AGRUPAMENTOS[agrupar], b.quantidade, b.colunaA, b.colunaB].join(';')
  const corpo = linhas.map((l) =>
    [
      textoCsv(l.rotulo ?? ''),
      l.quantidade,
      numeroCsv(Number(l.valor_a)),
      numeroCsv(Number(l.valor_b)),
    ].join(';'),
  )
  const t = totais(linhas)
  return [
    '﻿' + cab,
    ...corpo,
    ['Total', t.quantidade, numeroCsv(t.valor_a), numeroCsv(t.valor_b)].join(';'),
  ].join('\r\n')
}

export function totais(linhas: LinhaRelatorio[]) {
  return linhas.reduce(
    (t, l) => ({
      quantidade: t.quantidade + Number(l.quantidade),
      valor_a: t.valor_a + Number(l.valor_a),
      valor_b: t.valor_b + Number(l.valor_b),
    }),
    { quantidade: 0, valor_a: 0, valor_b: 0 },
  )
}
