import 'server-only'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>
export const POR_PAGINA_DOCS = 30

export async function listarTipos(supabase: Cliente) {
  const { data } = await supabase
    .from('tipos_documento')
    .select('id, nome, tem_validade')
    .eq('ativo', true)
    .order('ordem')
    .order('nome')
  return data ?? []
}

export async function buscarDocumentos(
  supabase: Cliente,
  f: {
    busca?: string
    tipo?: string
    situacao?: string
    cliente?: string
    pagina?: number
    limite?: number
  },
) {
  const limite = f.limite ?? POR_PAGINA_DOCS
  const pagina = Math.max(1, f.pagina ?? 1)
  const { data } = await supabase.rpc('buscar_documentos', {
    ...(f.busca ? { p_termo: f.busca } : {}),
    ...(f.tipo ? { p_tipo: f.tipo } : {}),
    p_situacao: f.situacao || 'ativos',
    ...(f.cliente ? { p_cliente: f.cliente } : {}),
    p_limite: limite,
    p_deslocamento: (pagina - 1) * limite,
  })
  return { linhas: data ?? [], total: Number(data?.[0]?.total ?? 0), pagina }
}
