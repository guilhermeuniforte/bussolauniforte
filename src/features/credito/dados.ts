import 'server-only'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export type FiltrosOperacoes = {
  etapa?: string | null
  modalidade?: string | null
  instituicao?: string | null
  corretor?: string | null
  cliente?: string | null
  termo?: string | null
}

export async function buscarOperacoes(supabase: Cliente, f: FiltrosOperacoes) {
  const { data, error } = await supabase.rpc('buscar_operacoes', {
    p_etapa: f.etapa ?? undefined,
    p_modalidade: f.modalidade ?? undefined,
    p_instituicao: f.instituicao ?? undefined,
    p_corretor: f.corretor ?? undefined,
    p_cliente: f.cliente ?? undefined,
    p_termo: f.termo ?? undefined,
  })
  if (error) throw error
  return (data ?? []).map((o) => ({ ...o, corretores: o.corretores ?? [] }))
}

export async function listarInstituicoes(supabase: Cliente, somenteAtivas = false) {
  let q = supabase.from('instituicoes_financeiras').select('*').order('nome')
  if (somenteAtivas) q = q.eq('ativa', true)
  const { data } = await q
  return data ?? []
}

export async function listarProdutosFinanceiros(supabase: Cliente, somenteAtivos = false) {
  let q = supabase
    .from('produtos_financeiros')
    .select('*, instituicoes_financeiras(nome, ativa)')
    .order('nome')
  if (somenteAtivos) q = q.eq('ativo', true)
  const { data } = await q
  return data ?? []
}

export async function carregarOperacao(supabase: Cliente, id: string) {
  const { data } = await supabase
    .from('operacoes_financeiras')
    .select(
      '*, clientes(id, nome), produtos_financeiros(id, nome, modalidade, bem, instituicoes_financeiras(id, nome, portal)), bens(id, descricao, tipo), operacao_corretores(corretor_id, percentual, perfis(nome))',
    )
    .eq('id', id)
    .maybeSingle()
  return data
}

export async function comissoesDaOperacao(supabase: Cliente, operacao: string) {
  const { data } = await supabase
    .from('comissoes_credito')
    .select('*, comissao_credito_corretores(corretor_id, percentual, valor, perfis(nome))')
    .eq('operacao_id', operacao)
    .order('numero')
  return data ?? []
}

export async function buscarComissoesCredito(
  supabase: Cliente,
  f: { mes?: string | null; status?: string | null },
) {
  let q = supabase
    .from('comissoes_credito')
    .select(
      '*, operacoes_financeiras(id, numero_contrato, grupo, cota, clientes(id, nome), produtos_financeiros(nome, instituicoes_financeiras(nome))), comissao_credito_corretores(corretor_id, percentual, valor, perfis(nome))',
    )
    .order('competencia')
    .limit(1000)
  if (f.mes) q = q.eq('competencia', f.mes)
  if (f.status === 'abertas') q = q.in('status', ['prevista', 'divergente'])
  else if (f.status) q = q.eq('status', f.status)
  const { data } = await q
  return data ?? []
}
