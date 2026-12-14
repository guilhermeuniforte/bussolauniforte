/** Faturas fora do padrão (Módulo 34): tipos e textos da aba Divergências. */

export type FaturaDivergente = {
  id: string
  apolice_id: string
  cliente_id: string
  cliente_nome: string
  numero_apolice: string | null
  seguradora: string
  ramo: string
  competencia: string
  valor: number
  referencia: number | null
  divergencia: string
  variacao: number | null
  historico: { competencia: string; valor: number }[] | null
  email_link: string | null
  conferida_em: string | null
  conferida_por: string | null
  observacao: string | null
}

/** "−81% (R$ 2.500,00 contra R$ 13.000,00 de costume)". */
export function textoVariacao(f: Pick<FaturaDivergente, 'variacao' | 'divergencia'>): string {
  if (f.variacao === null) return f.divergencia === 'abaixo' ? 'Bem abaixo' : 'Bem acima'
  return `${f.variacao > 0 ? '+' : ''}${f.variacao}%`
}

/** Agrupa por cliente para a lista (mais recente primeiro dentro do cliente). */
export function resumoDivergencias(lista: FaturaDivergente[]) {
  const pendentes = lista.filter((f) => !f.conferida_em)
  return {
    pendentes: pendentes.length,
    abaixo: pendentes.filter((f) => f.divergencia === 'abaixo').length,
    acima: pendentes.filter((f) => f.divergencia === 'acima').length,
    clientes: new Set(pendentes.map((f) => f.cliente_id)).size,
  }
}
