import 'server-only'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export type OpcoesApolice = Awaited<ReturnType<typeof carregarOpcoes>>

/** Listas para o cadastro: seguradoras, ramos, produtos (com seus ramos), parceiros e corretores. */
export async function carregarOpcoes(supabase: Cliente) {
  const [seguradoras, ramos, produtos, parceiros, corretores] = await Promise.all([
    supabase.from('seguradoras').select('id, nome').eq('ativa', true).order('nome'),
    supabase.from('ramos').select('id, nome').eq('ativo', true).order('nome'),
    supabase
      .from('produtos')
      .select('id, nome, seguradora_id, produto_ramos(ramo_id)')
      .eq('ativo', true)
      .order('nome'),
    supabase.from('parceiros').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
  ])
  return {
    seguradoras: seguradoras.data ?? [],
    ramos: ramos.data ?? [],
    produtos: (produtos.data ?? []).map((p) => ({
      id: p.id,
      nome: p.nome,
      seguradora_id: p.seguradora_id,
      ramos: p.produto_ramos.map((r) => r.ramo_id),
    })),
    parceiros: parceiros.data ?? [],
    corretores: corretores.data ?? [],
  }
}

export const POR_PAGINA_APOLICES = 30

export async function buscarApolices(
  supabase: Cliente,
  f: {
    busca?: string
    situacao?: string
    seguradora?: string
    ramo?: string
    corretor?: string
    vencimento?: string
    cliente?: string
    pagina?: number
    limite?: number
  },
) {
  const limite = f.limite ?? POR_PAGINA_APOLICES
  const pagina = Math.max(1, f.pagina ?? 1)
  const { data } = await supabase.rpc('buscar_apolices', {
    ...(f.busca ? { p_termo: f.busca } : {}),
    ...(f.situacao ? { p_situacao: f.situacao } : {}),
    ...(f.seguradora ? { p_seguradora: f.seguradora } : {}),
    ...(f.ramo ? { p_ramo: f.ramo } : {}),
    ...(f.corretor ? { p_corretor: f.corretor } : {}),
    ...(f.vencimento ? { p_vencimento: f.vencimento } : {}),
    ...(f.cliente ? { p_cliente: f.cliente } : {}),
    p_limite: limite,
    p_deslocamento: (pagina - 1) * limite,
  })
  return { linhas: data ?? [], total: Number(data?.[0]?.total ?? 0), pagina }
}
