/**
 * Faturamento de uma apólice de transporte (Módulo 32): uma linha por mês de competência, juntando
 * a fatura enviada pela Uniforte (faturas), os valores lançados (averbacoes) e o pagamento do
 * boleto (parcela da averbação). A comissão sai sobre o prêmio líquido de cada fatura.
 */

export type FaturaDoMes = {
  id: string
  competencia: string
  situacao: string
  enviada_em: string | null
  enviada_por_nome: string | null
  valor: number | null
  vencimento_boleto: string | null
  email_link: string | null
  divergencia?: string | null
  divergencia_referencia?: number | null
  divergencia_conferida_em?: string | null
}

export type AverbacaoDoMes = {
  id: string
  competencia: string
  premio_liquido: number
  iof: number
  premio_total: number
  percentual_comissao: number | null
  vencimento: string | null
  status: string
}

export type ParcelaDoMes = {
  id: string
  averbacao_id: string | null
  status: string
  vencimento: string
  valor: number
  data_pagamento: string | null
}

export type SituacaoMes = 'paga' | 'enviada' | 'pendente' | 'sem_movimento' | 'cancelada'

export type LinhaFaturamento<A extends AverbacaoDoMes = AverbacaoDoMes> = {
  competencia: string
  situacao: SituacaoMes
  fatura: FaturaDoMes | null
  averbacao: A | null
  parcela: ParcelaDoMes | null
  /** Valor do boleto (com IOF). */
  valor: number | null
  vencimento: string | null
  premioLiquido: number | null
  comissao: number | null
}

/** Primeiro mês com faturas lidas pelo sistema (o mesmo da tela Faturamento). */
export const PRIMEIRO_MES = '2026-06-01'

const mes = (iso: string) => `${iso.slice(0, 7)}-01`
function somarMes(iso: string, n: number) {
  const [a, m] = [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1 + n]
  const d = new Date(Date.UTC(a + Math.floor(m / 12), ((m % 12) + 12) % 12, 1))
  return d.toISOString().slice(0, 10)
}

/**
 * Meses da vigência (a partir de jun/26) até o mês anterior ao atual — a fatura de um mês chega no
 * seguinte —, mais qualquer mês que já tenha fatura ou lançamento. Mais recente primeiro.
 */
export function linhasDeFaturamento<A extends AverbacaoDoMes>(entrada: {
  inicio: string
  fim: string
  hoje: string
  percentualApolice: number | null
  faturas: FaturaDoMes[]
  averbacoes: A[]
  parcelas: ParcelaDoMes[]
}): LinhaFaturamento<A>[] {
  const meses = new Set<string>()
  const inicio = mes(entrada.inicio) > PRIMEIRO_MES ? mes(entrada.inicio) : PRIMEIRO_MES
  const ultimoFechado = somarMes(mes(entrada.hoje), -1)
  const fim = mes(entrada.fim) < ultimoFechado ? mes(entrada.fim) : ultimoFechado
  for (let m = inicio; m <= fim; m = somarMes(m, 1)) meses.add(m)
  entrada.faturas.forEach((f) => meses.add(mes(f.competencia)))
  entrada.averbacoes.forEach((a) => meses.add(mes(a.competencia)))

  return [...meses]
    .sort()
    .reverse()
    .map((competencia) => {
      const fatura = entrada.faturas.find((f) => mes(f.competencia) === competencia) ?? null
      const averbacao = entrada.averbacoes.find((a) => mes(a.competencia) === competencia) ?? null
      const parcela = averbacao
        ? (entrada.parcelas.find((p) => p.averbacao_id === averbacao.id) ?? null)
        : null
      const situacao: SituacaoMes =
        averbacao?.status === 'cancelada' || parcela?.status === 'cancelada'
          ? 'cancelada'
          : parcela?.status === 'paga'
            ? 'paga'
            : fatura?.situacao === 'dispensada'
              ? 'sem_movimento'
              : fatura?.situacao === 'enviada' || averbacao
                ? 'enviada'
                : 'pendente'
      const perc = averbacao?.percentual_comissao ?? entrada.percentualApolice ?? 0
      return {
        competencia,
        situacao,
        fatura,
        averbacao,
        parcela,
        valor: averbacao ? Number(averbacao.premio_total) : (fatura?.valor ?? null),
        vencimento:
          parcela?.vencimento ?? averbacao?.vencimento ?? fatura?.vencimento_boleto ?? null,
        premioLiquido: averbacao ? Number(averbacao.premio_liquido) : null,
        comissao: averbacao
          ? Math.round(Number(averbacao.premio_liquido) * Number(perc)) / 100
          : null,
      }
    })
}

/** Totais das faturas válidas (sem as canceladas e sem movimento). */
export function totaisFaturamento<A extends AverbacaoDoMes>(linhas: LinhaFaturamento<A>[]) {
  const validas = linhas.filter((l) => l.situacao === 'enviada' || l.situacao === 'paga')
  const soma = (f: (l: LinhaFaturamento<A>) => number | null) =>
    Math.round(validas.reduce((s, l) => s + (f(l) ?? 0), 0) * 100) / 100
  return {
    boletos: soma((l) => l.valor),
    premioLiquido: soma((l) => l.premioLiquido),
    comissao: soma((l) => l.comissao),
    comissaoPaga: soma((l) => (l.situacao === 'paga' ? l.comissao : 0)),
    pendentes: linhas.filter((l) => l.situacao === 'pendente').length,
    aPagar: linhas.filter((l) => l.situacao === 'enviada').length,
  }
}
