// Cálculo da divisão da comissão (função pura, usada no simulador e, no Módulo 8, no financeiro).
//
// Prêmio líquido × % da seguradora = comissão total.
// Comissão total × % do parceiro = parte da Uniforte.
// O restante é dos corretores da venda, dividido conforme o percentual de cada um (soma 100%).

export type CorretorNaDivisao = { id: string; nome: string; percentual: number }

export type ResultadoDivisao = {
  comissaoTotal: number
  parceiro: number
  corretores: (CorretorNaDivisao & { valor: number })[]
  totalCorretores: number
}

const arredondar = (v: number) => Math.round(v * 100) / 100

/** Soma dos percentuais dos corretores (deve ser 100). */
export function somaPercentuais(corretores: { percentual: number }[]) {
  return arredondar(
    corretores.reduce((s, c) => s + (Number.isFinite(c.percentual) ? c.percentual : 0), 0),
  )
}

/** Divide igualmente entre N corretores (ex.: 3 → 33,34 + 33,33 + 33,33). */
export function dividirIgualmente(qtd: number): number[] {
  if (qtd <= 0) return []
  const base = Math.floor((100 / qtd) * 100) / 100
  const sobra = arredondar(100 - base * qtd)
  return Array.from({ length: qtd }, (_, i) => (i === 0 ? arredondar(base + sobra) : base))
}

/**
 * Calcula os valores em R$. Os centavos que sobram do arredondamento vão para o primeiro corretor,
 * para a soma bater exatamente com a comissão total.
 */
export function calcularDivisao(
  premioLiquido: number,
  percentualComissao: number,
  percentualParceiro: number,
  corretores: CorretorNaDivisao[],
): ResultadoDivisao {
  const comissaoTotal = arredondar((premioLiquido * percentualComissao) / 100)
  const parceiro = arredondar((comissaoTotal * percentualParceiro) / 100)
  const totalCorretores = arredondar(comissaoTotal - parceiro)
  const valores = corretores.map((c) => ({
    ...c,
    valor: arredondar((totalCorretores * c.percentual) / 100),
  }))
  const diferenca = arredondar(totalCorretores - valores.reduce((s, c) => s + c.valor, 0))
  if (valores.length && somaPercentuais(corretores) === 100 && diferenca !== 0) {
    valores[0] = { ...valores[0], valor: arredondar(valores[0].valor + diferenca) }
  }
  return { comissaoTotal, parceiro, corretores: valores, totalCorretores }
}
