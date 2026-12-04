import 'server-only'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import type { LinhaRenovacao } from './componentes/painel-renovacoes'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export type FiltrosRenovacao = {
  mes: string | null // aaaa-mm-01
  corretor?: string | null
  seguradora?: string | null
  ramo?: string | null
}

const args = (f: FiltrosRenovacao) => ({
  ...(f.mes ? { p_mes: f.mes } : {}),
  ...(f.corretor ? { p_corretor: f.corretor } : {}),
  ...(f.seguradora ? { p_seguradora: f.seguradora } : {}),
  ...(f.ramo ? { p_ramo: f.ramo } : {}),
})

export async function buscarRenovacoes(supabase: Cliente, f: FiltrosRenovacao) {
  const { data } = await supabase.rpc('buscar_renovacoes', args(f))
  return (data ?? []) as LinhaRenovacao[]
}

export async function indicadoresRenovacoes(supabase: Cliente, f: FiltrosRenovacao) {
  const { data } = await supabase.rpc('indicadores_renovacoes', args(f))
  return (
    data ?? {
      total: 0,
      abertas: 0,
      renovadas: 0,
      perdidas: 0,
      nao_renovar: 0,
      taxa: null,
      premio_aberto: 0,
      motivos: [],
    }
  )
}

export async function opcoesFiltro(supabase: Cliente) {
  const [seguradoras, ramos, corretores] = await Promise.all([
    supabase.from('seguradoras').select('id, nome').order('nome'),
    supabase.from('ramos').select('id, nome').order('nome'),
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
  ])
  return {
    seguradoras: seguradoras.data ?? [],
    ramos: ramos.data ?? [],
    corretores: corretores.data ?? [],
  }
}

/** Mês atual em Brasília (aaaa-mm). */
export function mesAtual() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())
}
