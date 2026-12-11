import 'server-only'

/** "300", "300,00", "R$ 1.500,50" → número (vazio ou inválido → 0). */
export function lerValorReais(v: string | undefined): number {
  const t = (v ?? '').replace(/R\$/i, '').replace(/\s/g, '')
  if (!t) return 0
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Variáveis da IA (cadastradas na Vercel). Sem chave ou sem teto, a IA fica desligada. */
export function configIA() {
  const fornecedor = (process.env.IA_FORNECEDOR ?? '').trim().toLowerCase()
  const bruta = (process.env.IA_API_KEY ?? '').trim()
  const chave = bruta.length > 20 ? bruta : null
  const tetoBrl = lerValorReais(process.env.IA_TETO_MENSAL_BRL)
  const fornecedorOk = fornecedor === 'anthropic'
  return {
    disponivel: fornecedorOk && !!chave && tetoBrl > 0,
    chave,
    tetoBrl,
    fornecedor,
    /** Para a tela de Configurações dizer o que falta (sem mostrar a chave). */
    diagnostico: {
      fornecedor: fornecedorOk,
      chave: !!chave,
      teto: tetoBrl > 0,
    },
  }
}
