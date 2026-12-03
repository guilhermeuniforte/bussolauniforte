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

/** Documentos ligados a uma apólice, no mesmo formato da lista. */
export async function documentosDaApolice(supabase: Cliente, apoliceId: string) {
  const { data } = await supabase
    .from('documentos')
    .select(
      'id, cliente_id, tipo_id, nome, validade, versao_atual, excluido_em, criado_em, clientes(nome), tipos_documento(nome), perfis!documentos_enviado_por_fkey(nome), documento_versoes(id, versao, mime, tamanho, nome_arquivo)',
    )
    .eq('apolice_id', apoliceId)
    .is('excluido_em', null)
    .order('criado_em', { ascending: false })
  return (data ?? []).map((d) => {
    const v = d.documento_versoes.find((x) => x.versao === d.versao_atual)
    return {
      id: d.id,
      cliente_id: d.cliente_id,
      cliente_nome: d.clientes?.nome ?? '',
      tipo_id: d.tipo_id,
      tipo_nome: d.tipos_documento?.nome ?? '',
      nome: d.nome,
      validade: d.validade,
      versao_atual: d.versao_atual,
      excluido_em: d.excluido_em,
      criado_em: d.criado_em,
      enviado_por: d.perfis?.nome ?? null,
      versao_id: v?.id ?? null,
      mime: v?.mime ?? null,
      tamanho: v?.tamanho ?? null,
      nome_arquivo: v?.nome_arquivo ?? null,
    }
  })
}
