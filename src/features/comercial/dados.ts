import 'server-only'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { diasAtras, hojeSP } from './periodo'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export type FiltrosFunil = {
  corretor?: string | null
  ramo?: string | null
  tipo?: string | null
  incluirRenovacoes?: boolean
  cliente?: string | null
  concluidasDesde?: string
}

export { hojeSP }

export async function buscarFunil(supabase: Cliente, f: FiltrosFunil) {
  const { data, error } = await supabase.rpc('buscar_funil', {
    p_corretor: f.corretor ?? undefined,
    p_ramo: f.ramo ?? undefined,
    p_tipo: f.tipo ?? undefined,
    p_incluir_renovacoes: f.incluirRenovacoes ?? true,
    p_concluidas_desde: f.concluidasDesde ?? diasAtras(60),
    p_cliente: f.cliente ?? undefined,
  })
  if (error) throw error
  return (data ?? []).map((l) => ({ ...l, corretores: l.corretores ?? [] }))
}

export async function opcoesComercial(supabase: Cliente) {
  const [seguradoras, ramos, corretores, produtos] = await Promise.all([
    supabase.from('seguradoras').select('id, nome').eq('ativa', true).order('nome'),
    supabase.from('ramos').select('id, nome').order('nome'),
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('produtos').select('id, nome, seguradora_id').eq('ativo', true).order('nome'),
  ])
  return {
    seguradoras: seguradoras.data ?? [],
    ramos: ramos.data ?? [],
    corretores: corretores.data ?? [],
    produtos: produtos.data ?? [],
  }
}

export async function carregarOportunidade(supabase: Cliente, id: string) {
  const { data } = await supabase
    .from('oportunidades')
    .select(
      '*, clientes(id, nome, status, tipo), ramos(id, nome), perfis!oportunidades_corretor_id_fkey(id, nome), corretor2:perfis!oportunidades_corretor2_id_fkey(id, nome), corretor3:perfis!oportunidades_corretor3_id_fkey(id, nome)',
    )
    .eq('id', id)
    .maybeSingle()
  return data
}

export async function listarCotacoes(
  supabase: Cliente,
  alvo: { oportunidade?: string; renovacao?: string },
) {
  let q = supabase
    .from('cotacoes')
    .select(
      '*, seguradoras(nome), produtos(nome), documentos(id, nome, excluido_em, versao_atual, documento_versoes(id, versao))',
    )
    .order('premio_total', { ascending: true, nullsFirst: false })
  q = alvo.oportunidade
    ? q.eq('oportunidade_id', alvo.oportunidade)
    : q.eq('renovacao_id', alvo.renovacao!)
  const { data } = await q
  return data ?? []
}

export async function historicoEtapas(supabase: Cliente, oportunidade: string) {
  const { data } = await supabase
    .from('oportunidade_etapas')
    .select('id, etapa, em, perfis(nome)')
    .eq('oportunidade_id', oportunidade)
    .order('em', { ascending: false })
  return data ?? []
}
