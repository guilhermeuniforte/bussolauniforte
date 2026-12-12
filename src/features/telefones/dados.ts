import 'server-only'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { ordenarTelefones, type TelefoneUtil } from './esquemas'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>
const CAMPOS = 'id, seguradora_id, nome, descricao, numero, ordem'

/** Telefones de uma seguradora (assistência 24h, sinistro...). */
export async function telefonesDaSeguradora(
  supabase: Cliente,
  seguradoraId: string,
): Promise<TelefoneUtil[]> {
  const { data } = await supabase
    .from('telefones_uteis')
    .select(CAMPOS)
    .eq('seguradora_id', seguradoraId)
  return ordenarTelefones(data ?? [])
}

/** Telefones da Uniforte: os de atendimento (sem nome) e os contatos (com nome). */
export async function telefonesDaUniforte(supabase: Cliente) {
  const { data } = await supabase.from('telefones_uteis').select(CAMPOS).is('seguradora_id', null)
  const todos = ordenarTelefones(data ?? [])
  return {
    atendimento: todos.filter((t) => !t.nome),
    contatos: todos.filter((t) => !!t.nome),
  }
}

/** Todos, com o nome da seguradora (Jarvis e busca). */
export async function todosOsTelefones(supabase: Cliente) {
  const { data } = await supabase
    .from('telefones_uteis')
    .select(`${CAMPOS}, seguradoras(nome)`)
    .limit(1000)
  return ordenarTelefones(
    (data ?? []).map(({ seguradoras, ...t }) => ({ ...t, seguradora: seguradoras?.nome ?? null })),
  )
}
