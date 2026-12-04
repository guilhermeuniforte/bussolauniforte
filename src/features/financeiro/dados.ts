import 'server-only'
import { mesParaData } from '@/features/renovacoes/esquemas'
import { mesAtual } from './esquemas'

export type Params = Promise<Record<string, string | string[] | undefined>>
export const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

/** Mês do filtro: "aaaa-mm" válido, "todos" (quando permitido) ou o mês atual. */
export function mesDoFiltro(v: string | string[] | undefined, permitirTodos = false) {
  const t = texto(v)
  if (permitirTodos && t === 'todos') return null
  return mesParaData(t) ? t! : mesAtual()
}
