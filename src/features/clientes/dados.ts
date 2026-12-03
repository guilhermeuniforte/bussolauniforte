import 'server-only'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export async function contextoClientes() {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  return { supabase, perfil, ehAdmin: perfil.papel === 'admin' }
}

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export async function listarCorretores(supabase: Cliente) {
  const { data } = await supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome')
  return data ?? []
}

export const POR_PAGINA = 30

export type FiltrosClientes = {
  busca?: string
  status?: string
  responsavel?: string
  origem?: string
  pagina?: number
}

export async function buscarClientes(supabase: Cliente, f: FiltrosClientes) {
  const pagina = Math.max(1, f.pagina ?? 1)
  const { data, error } = await supabase.rpc('buscar_clientes', {
    ...(f.busca ? { p_termo: f.busca } : {}),
    ...(f.status ? { p_status: f.status } : {}),
    ...(f.responsavel ? { p_responsavel: f.responsavel } : {}),
    ...(f.origem ? { p_origem: f.origem } : {}),
    p_limite: POR_PAGINA,
    p_deslocamento: (pagina - 1) * POR_PAGINA,
  })
  return { linhas: data ?? [], total: Number(data?.[0]?.total ?? 0), pagina, erro: !!error }
}
