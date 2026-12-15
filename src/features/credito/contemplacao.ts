/** Cota do Painel (Módulo 42): mais perto da contemplação. */
export type CotaContemplacao = {
  id: string
  cliente_nome: string
  produto: string
  instituicao: string
  grupo: string | null
  cota: string | null
  valor_carta: number | null
  prazo_meses: number | null
  meses_pagos: number | null
  percentual_prazo: number | null
  proxima_assembleia: string | null
  lance_percentual: number | null
}

/** Por que a cota está na lista, em poucas palavras. */
export function motivoContemplacao(c: CotaContemplacao, hoje = new Date()): string {
  const iso = hoje.toISOString().slice(0, 10)
  if (c.proxima_assembleia && c.proxima_assembleia >= iso) {
    const lance =
      c.lance_percentual !== null
        ? ` com lance de ${String(c.lance_percentual).replace('.', ',')}%`
        : ' sem lance informado'
    return `Assembleia marcada${lance}`
  }
  if (c.percentual_prazo !== null) return `Pela parte do prazo cumprida`
  return 'Sem data de adesão ou prazo: preencha na cota'
}
