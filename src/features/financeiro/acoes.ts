'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import type { Json } from '@/lib/supabase/database.types'
import {
  ajusteComissaoSchema,
  baixaSchema,
  estornoSchema,
  modeloSchema,
  parcelaSchema,
  recebimentoSchema,
  type LinhaImportacao,
} from './esquemas'

export type EstadoFinanceiro = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo?: string, texto?: string) {
  if (codigo === '42501') return 'Sem permissão para este registro.'
  if (codigo === '23514')
    return texto && !texto.includes('violates') ? texto : 'Valor fora do permitido.'
  if (codigo === '23505') return 'Já existe um registro com esse nome.'
  if (codigo === '22023') return texto ?? 'Dados inválidos.'
  return 'Não foi possível salvar. Tente de novo.'
}

const atualizar = (apoliceId?: string | null) => {
  revalidatePath('/financeiro', 'layout')
  if (apoliceId) revalidatePath(`/apolices/${apoliceId}`)
}

// ------------------------------------------------------------------------------------
// Parcelas
// ------------------------------------------------------------------------------------
export async function salvarParcela(
  _: EstadoFinanceiro,
  formData: FormData,
): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  const d = parcelaSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('parcelas')
    .update({ vencimento: d.data.vencimento, valor: d.data.valor, observacoes: d.data.observacoes })
    .eq('id', d.data.id)
    .select('apolice_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.apolice_id)
  return { ok: true }
}

export async function darBaixa(ids: string[], dataPagamento: string): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  const d = baixaSchema.safeParse({ ids, data_pagamento: dataPagamento })
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Dados inválidos.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('parcelas')
    .update({ status: 'paga', data_pagamento: d.data.data_pagamento })
    .in('id', d.data.ids)
    .in('status', ['a_vencer', 'atrasada', 'sem_informacao'])
    .select('apolice_id')
  if (error) return { erro: mensagem(error.code) }
  atualizar(data?.[0]?.apolice_id)
  return { ok: true }
}

/** Desfaz a baixa (volta para a vencer/atrasada) ou reativa uma parcela cancelada. */
export async function reabrirParcela(id: string): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Parcela inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('parcelas')
    .update({ status: 'a_vencer', data_pagamento: null })
    .eq('id', id)
    .select('apolice_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.apolice_id)
  return { ok: true }
}

export async function cancelarParcela(id: string): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Parcela inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('parcelas')
    .update({ status: 'cancelada' })
    .eq('id', id)
    .select('apolice_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.apolice_id)
  return { ok: true }
}

export async function regerarParcelas(
  apoliceId: string,
  primeiroVencimento: string | null,
): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(apoliceId).success) return { erro: 'Apólice inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('regerar_parcelas', {
    p_apolice_id: apoliceId,
    ...(primeiroVencimento ? { p_primeiro_vencimento: primeiroVencimento } : {}),
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar(apoliceId)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Comissões
// ------------------------------------------------------------------------------------
export async function registrarRecebimento(
  _: EstadoFinanceiro,
  formData: FormData,
): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  const d = recebimentoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('comissoes')
    .update({ valor_recebido: d.data.valor_recebido, data_recebimento: d.data.data_recebimento })
    .eq('id', d.data.id)
    .neq('status', 'cancelada')
    .select('apolice_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.apolice_id)
  return { ok: true }
}

export async function limparRecebimento(id: string): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Comissão inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('comissoes')
    .update({ valor_recebido: null, data_recebimento: null })
    .eq('id', id)
    .select('apolice_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.apolice_id)
  return { ok: true }
}

export async function ajustarComissao(
  _: EstadoFinanceiro,
  formData: FormData,
): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  const d = ajusteComissaoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('comissoes')
    .update({
      valor_bruto: d.data.valor_bruto,
      percentual_parceiro: d.data.percentual_parceiro,
      observacoes: d.data.observacoes,
    })
    .eq('id', d.data.id)
    .select('apolice_id')
    .maybeSingle()
  if (error || !data)
    return {
      erro:
        error?.code === '23514'
          ? 'Comissão positiva não pode virar negativa (use o estorno).'
          : mensagem(error?.code ?? '42501'),
    }
  atualizar(data.apolice_id)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Estorno
// ------------------------------------------------------------------------------------
export async function simularEstorno(entrada: {
  apolice_id: string
  metodo: string
  data: string
  valor?: string
}) {
  await obterUsuarioAtual()
  const d = estornoSchema.safeParse({ ...entrada, cancelar_parcelas: false })
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Dados inválidos.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('calcular_estorno', {
    p_apolice_id: d.data.apolice_id,
    p_metodo: d.data.metodo,
    p_data: d.data.data,
    ...(d.data.valor !== null ? { p_valor: d.data.valor } : {}),
  })
  if (error || !data) return { erro: mensagem(error?.code, error?.message) }
  return { resultado: data }
}

export async function registrarEstorno(
  _: EstadoFinanceiro,
  formData: FormData,
): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  const d = estornoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('registrar_estorno', {
    p_apolice_id: d.data.apolice_id,
    p_metodo: d.data.metodo,
    p_data: d.data.data,
    p_cancelar_parcelas: d.data.cancelar_parcelas,
    ...(d.data.valor !== null ? { p_valor: d.data.valor } : {}),
    ...(d.data.observacoes ? { p_observacoes: d.data.observacoes } : {}),
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar(d.data.apolice_id)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Conferência
// ------------------------------------------------------------------------------------
export async function salvarModelo(entrada: unknown): Promise<EstadoFinanceiro & { id?: string }> {
  await obterUsuarioAtual()
  const d = modeloSchema.safeParse(entrada)
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Confira o modelo.' }
  const supabase = await criarClienteServidor()
  const { id, ...dados } = d.data
  const consulta = id
    ? supabase.from('modelos_importacao').update(dados).eq('id', id).select('id').single()
    : supabase.from('modelos_importacao').insert(dados).select('id').single()
  const { data, error } = await consulta
  if (error || !data) return { erro: mensagem(error?.code) }
  revalidatePath('/financeiro/conferencia')
  return { ok: true, id: data.id }
}

const linhaSchema = z.object({
  linha: z.number().int(),
  apolice: z.string().max(80).nullable(),
  endosso: z.string().max(80).nullable(),
  parcela: z.number().int().min(0).max(999).nullable(),
  valor: z.number().finite(),
  data: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  cliente: z.string().max(200).nullable(),
})

export async function importarArquivo(
  modeloId: string,
  arquivo: string,
  linhas: LinhaImportacao[],
): Promise<EstadoFinanceiro & { id?: string }> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(modeloId).success) return { erro: 'Escolha ou salve o modelo.' }
  const d = z.array(linhaSchema).min(1, 'Nenhuma linha válida.').max(5000).safeParse(linhas)
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Linhas inválidas.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('importar_comissoes', {
    p_modelo_id: modeloId,
    p_arquivo: arquivo.slice(0, 200),
    p_linhas: d.data as unknown as Json,
  })
  if (error || !data) return { erro: mensagem(error?.code, error?.message) }
  atualizar()
  return { ok: true, id: data }
}

export async function resolverLinha(
  linhaId: string,
  acao: 'ignorar' | 'tentar' | 'vincular',
  comissaoId?: string,
): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(linhaId).success) return { erro: 'Linha inválida.' }
  if (acao === 'vincular' && !z.uuid().safeParse(comissaoId).success)
    return { erro: 'Escolha a comissão.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('resolver_linha', {
    p_linha: linhaId,
    p_acao: acao,
    ...(comissaoId ? { p_comissao: comissaoId } : {}),
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar()
  return { ok: true }
}

export async function desfazerImportacao(id: string): Promise<EstadoFinanceiro> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Importação inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('desfazer_importacao', { p_importacao_id: id })
  if (error) return { erro: mensagem(error.code) }
  atualizar()
  return { ok: true }
}

/** Comissões em aberto de uma apólice (para vincular uma linha à mão). */
export async function comissoesEmAberto(termo: string) {
  await obterUsuarioAtual()
  const t = termo.trim()
  if (t.length < 2) return []
  const supabase = await criarClienteServidor()
  const { data } = await supabase.rpc('buscar_comissoes', {
    p_status: 'abertas',
    p_termo: t,
    p_limite: 30,
  })
  return (data ?? [])
    .filter((c) => c.valor_recebido === null)
    .map((c) => ({
      id: c.id,
      rotulo: `${c.cliente_nome} · ${c.numero_apolice ?? 's/ nº'} · ${c.origem_descricao}`,
      competencia: c.competencia,
      valor_corretora: c.valor_corretora,
    }))
}

export async function rodarRotinaFinanceiro(): Promise<EstadoFinanceiro & { resumo?: string }> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') return { erro: 'Só o administrador pode rodar a rotina.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('rotina_financeiro', {})
  if (error) return { erro: 'Não foi possível rodar a rotina.' }
  const r = data as { parcelas_atrasadas?: number; avisos?: number }
  atualizar()
  return {
    ok: true,
    resumo: `${r.parcelas_atrasadas ?? 0} parcela(s) marcada(s) como atrasada(s) e ${r.avisos ?? 0} aviso(s).`,
  }
}
