import 'server-only'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export async function buscarSinistros(
  supabase: Cliente,
  f: {
    etapa?: string | null
    responsavel?: string | null
    cliente?: string | null
    apolice?: string | null
  },
) {
  const { data, error } = await supabase.rpc('buscar_sinistros', {
    p_etapa: f.etapa ?? undefined,
    p_responsavel: f.responsavel ?? undefined,
    p_cliente: f.cliente ?? undefined,
    p_apolice: f.apolice ?? undefined,
  })
  if (error) throw error
  return data ?? []
}

export async function listarTiposSinistro(supabase: Cliente, somenteAtivos = false) {
  let q = supabase.from('tipos_sinistro').select('*').order('ordem').order('nome')
  if (somenteAtivos) q = q.eq('ativo', true)
  const { data } = await q
  return data ?? []
}

export async function carregarSinistro(supabase: Cliente, id: string) {
  const { data } = await supabase
    .from('sinistros')
    .select(
      '*, clientes(id, nome), apolices(id, numero_apolice, numero_proposta, ramo_id, seguradora_id, seguradoras(nome), ramos(nome, grupo)), tipos_sinistro(id, nome), responsavel:perfis!sinistros_responsavel_id_fkey(id, nome), itens_apolice(id, descricao)',
    )
    .eq('id', id)
    .maybeSingle()
  return data
}

export async function detalhesSinistro(supabase: Cliente, id: string) {
  const [checklist, andamentos, documentos] = await Promise.all([
    supabase
      .from('sinistro_checklist')
      .select(
        '*, documentos(id, nome, versao_atual, documento_versoes(id, versao)), autor:perfis!sinistro_checklist_atualizado_por_fkey(nome)',
      )
      .eq('sinistro_id', id)
      .order('ordem')
      .order('criado_em'),
    supabase
      .from('sinistro_andamentos')
      .select('id, texto, etapa, criado_em, perfis(nome)')
      .eq('sinistro_id', id)
      .order('criado_em', { ascending: false }),
    supabase
      .from('documentos')
      .select('id, nome, versao_atual, documento_versoes(id, versao)')
      .eq('sinistro_id', id)
      .is('excluido_em', null)
      .order('criado_em', { ascending: false }),
  ])
  return {
    checklist: checklist.data ?? [],
    andamentos: andamentos.data ?? [],
    documentos: documentos.data ?? [],
  }
}

export async function modelosChecklist(supabase: Cliente) {
  const { data } = await supabase
    .from('checklist_sinistro_modelo')
    .select('*')
    .order('ordem')
    .order('criado_em')
  return data ?? []
}
