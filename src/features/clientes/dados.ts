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

/**
 * Cadastro de corretores (com e sem usuário) para marcar no cliente: os ativos e, mesmo
 * inativos, os que já estão ligados a ele (para não sumirem ao salvar).
 */
export async function listarEquipe(supabase: Cliente, ligados: string[] = []) {
  const { data } = await supabase
    .from('corretores')
    .select('id, nome, perfil_id, ativo')
    .order('nome')
  return (data ?? [])
    .filter((c) => c.ativo || ligados.includes(c.id))
    .map(({ id, nome, perfil_id }) => ({ id, nome, perfil_id }))
}

/** Corretores ligados ao cliente (ids e nomes, em ordem alfabética). */
export async function corretoresDoCliente(supabase: Cliente, clienteId: string) {
  const { data } = await supabase
    .from('cliente_corretores')
    .select('corretor_id, corretores(nome, perfil_id)')
    .eq('cliente_id', clienteId)
  return (data ?? [])
    .map((l) => ({
      id: l.corretor_id,
      nome: l.corretores?.nome ?? '',
      temUsuario: !!l.corretores?.perfil_id,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export const POR_PAGINA = 30

export type FiltrosClientes = {
  busca?: string
  status?: string
  responsavel?: string
  corretor?: string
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
    ...(f.corretor ? { p_corretor: f.corretor } : {}),
    p_limite: POR_PAGINA,
    p_deslocamento: (pagina - 1) * POR_PAGINA,
  })
  return { linhas: data ?? [], total: Number(data?.[0]?.total ?? 0), pagina, erro: !!error }
}
