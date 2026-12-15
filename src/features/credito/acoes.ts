'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { ajusteComissaoSchema, recebimentoSchema } from '@/features/financeiro/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import {
  etapaOperacaoSchema,
  instituicaoSchema,
  operacaoSchema,
  produtoFinanceiroSchema,
} from './esquemas'

export type EstadoCredito = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo?: string, texto?: string) {
  if (codigo === '42501') return 'Sem permissão para este registro.'
  if (codigo === '23505') return 'Já existe um cadastro com esse nome.'
  if (codigo === '23503') return 'Este cadastro está em uso e não pode ser excluído (desative-o).'
  if (codigo === '23514')
    return texto?.includes('100%')
      ? 'A divisão (corretores + parceiro) precisa somar 100%.'
      : 'Valor fora do permitido.'
  return 'Não foi possível salvar. Tente de novo.'
}

const atualizar = (id?: string | null, clienteId?: string | null) => {
  revalidatePath('/credito', 'layout')
  if (id) revalidatePath(`/credito/${id}`)
  if (clienteId) revalidatePath(`/clientes/${clienteId}`)
  revalidatePath('/financeiro/extrato')
}

// ------------------------------------------------------------------------------------
// Instituições e produtos (cadastrados pelos usuários)
// ------------------------------------------------------------------------------------
export async function salvarInstituicao(
  id: string | null,
  _: EstadoCredito,
  formData: FormData,
): Promise<EstadoCredito> {
  await obterUsuarioAtual()
  const d = instituicaoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = id
    ? await supabase.from('instituicoes_financeiras').update(d.data).eq('id', id)
    : await supabase.from('instituicoes_financeiras').insert(d.data)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/cadastros/instituicoes-produtos')
  return { ok: true }
}

export async function salvarProdutoFinanceiro(
  id: string | null,
  _: EstadoCredito,
  formData: FormData,
): Promise<EstadoCredito> {
  await obterUsuarioAtual()
  const d = produtoFinanceiroSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = id
    ? await supabase.from('produtos_financeiros').update(d.data).eq('id', id)
    : await supabase.from('produtos_financeiros').insert(d.data)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/cadastros/instituicoes-produtos')
  return { ok: true }
}

export async function excluirCadastroCredito(
  tabela: 'instituicoes_financeiras' | 'produtos_financeiros',
  id: string,
): Promise<EstadoCredito> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin')
    return { erro: 'Só o administrador exclui cadastros. Você pode desativar.' }
  if (!z.uuid().safeParse(id).success) return { erro: 'Cadastro inválido.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from(tabela).delete().eq('id', id)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/cadastros/instituicoes-produtos')
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Operações
// ------------------------------------------------------------------------------------
export async function salvarOperacao(
  id: string | null,
  _: EstadoCredito,
  formData: FormData,
): Promise<EstadoCredito> {
  await obterUsuarioAtual()
  const d = operacaoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const { corretores, ...dados } = d.data
  const supabase = await criarClienteServidor()
  const { data: operacaoId, error } = await supabase.rpc('salvar_operacao', {
    p_id: id,
    p_dados: dados,
    p_corretores: corretores,
  })
  if (error || !operacaoId) return { erro: mensagem(error?.code, error?.message) }
  atualizar(operacaoId, dados.cliente_id)
  redirect(`/credito/${operacaoId}?salvo=${id ? '1' : 'novo'}`)
}

export async function mudarEtapaOperacao(entrada: {
  id: string
  etapa: string
  motivo?: string | null
}): Promise<EstadoCredito> {
  await obterUsuarioAtual()
  const d = etapaOperacaoSchema.safeParse(entrada)
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Dados inválidos.' }
  const supabase = await criarClienteServidor()
  const mudanca: { etapa: string; motivo?: string | null } = { etapa: d.data.etapa }
  if (d.data.motivo) mudanca.motivo = d.data.motivo
  const { data, error } = await supabase
    .from('operacoes_financeiras')
    .update(mudanca)
    .eq('id', d.data.id)
    .select('cliente_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(d.data.id, data.cliente_id)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Comissões da linha financeira
// ------------------------------------------------------------------------------------
async function operacaoDaComissao(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  id: string,
) {
  const { data } = await supabase
    .from('comissoes_credito')
    .select('operacao_id')
    .eq('id', id)
    .maybeSingle()
  return data?.operacao_id ?? null
}

export async function registrarRecebimentoCredito(
  _: EstadoCredito,
  formData: FormData,
): Promise<EstadoCredito> {
  await obterUsuarioAtual()
  const d = recebimentoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('comissoes_credito')
    .update({ valor_recebido: d.data.valor_recebido, data_recebimento: d.data.data_recebimento })
    .eq('id', d.data.id)
    .neq('status', 'cancelada')
    .select('operacao_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.operacao_id)
  return { ok: true }
}

export async function limparRecebimentoCredito(id: string): Promise<EstadoCredito> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Comissão inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('comissoes_credito')
    .update({ valor_recebido: null, data_recebimento: null })
    .eq('id', id)
  if (error) return { erro: mensagem(error.code) }
  atualizar(await operacaoDaComissao(supabase, id))
  return { ok: true }
}

export async function ajustarComissaoCredito(
  _: EstadoCredito,
  formData: FormData,
): Promise<EstadoCredito> {
  await obterUsuarioAtual()
  const d = ajusteComissaoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  if (d.data.valor_bruto < 0) return { erro: 'Informe um valor positivo.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('comissoes_credito')
    .update({
      valor_bruto: d.data.valor_bruto,
      percentual_parceiro: d.data.percentual_parceiro,
      observacoes: d.data.observacoes,
    })
    .eq('id', d.data.id)
    .select('operacao_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.operacao_id)
  return { ok: true }
}

/** Bens do cliente (imóveis e veículos) para escolher a garantia. */
export async function bensDoCliente(clienteId: string) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(clienteId).success) return []
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('bens')
    .select('id, descricao, tipo')
    .eq('cliente_id', clienteId)
    .in('tipo', ['imovel', 'veiculo', 'equipamento'])
    .order('descricao')
  return data ?? []
}
