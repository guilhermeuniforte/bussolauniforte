'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import {
  apoliceSchema,
  averbacaoSchema,
  coberturaSchema,
  endossoSchema,
  itemSchema,
} from './esquemas'

export type EstadoApolice = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo: string | undefined, texto?: string) {
  if (codigo === '23505') return 'Já existe uma apólice com esse número nessa seguradora.'
  if (codigo === '23514')
    return texto?.includes('100%') ? texto : 'Algum valor está fora do permitido.'
  if (codigo === '42501') return 'Sem permissão para este cliente.'
  if (codigo === '23503') return 'Este registro está em uso.'
  return 'Não foi possível salvar. Tente de novo.'
}

const atualizar = (apoliceId?: string, clienteId?: string) => {
  revalidatePath('/apolices')
  if (apoliceId) revalidatePath(`/apolices/${apoliceId}`)
  if (clienteId) revalidatePath(`/clientes/${clienteId}`)
}

// ------------------------------------------------------------------------------------
// Apólice
// ------------------------------------------------------------------------------------
export async function salvarApolice(
  id: string | null,
  _: EstadoApolice,
  formData: FormData,
): Promise<EstadoApolice> {
  await obterUsuarioAtual()
  const v = apoliceSchema.safeParse(Object.fromEntries(formData))
  if (!v.success) return { campos: errosPorCampo(v.error), erro: 'Confira os campos destacados.' }
  const { corretores, ...dados } = v.data

  const supabase = await criarClienteServidor()
  const { data: apoliceId, error } = await supabase.rpc('salvar_apolice', {
    p_id: id,
    p_dados: dados,
    p_corretores: corretores,
  })
  if (error || !apoliceId) return { erro: mensagem(error?.code, error?.message) }

  // Corretores que saíram da divisão.
  await supabase
    .from('apolice_corretores')
    .delete()
    .eq('apolice_id', apoliceId)
    .not('corretor_id', 'in', `(${corretores.map((c) => c.corretor_id).join(',')})`)

  // Renovação: copia os itens e coberturas ativos da apólice anterior (pode ajustar depois).
  if (!id && dados.apolice_anterior_id && formData.get('copiar_itens') === 'on') {
    await copiarItens(supabase, dados.apolice_anterior_id, apoliceId)
  }

  // Veio de uma oportunidade do funil (Módulo 9): marca como ganha e liga à apólice.
  const oportunidade = formData.get('oportunidade_id')
  if (!id && typeof oportunidade === 'string' && z.uuid().safeParse(oportunidade).success) {
    await supabase.rpc('ganhar_oportunidade', {
      p_oportunidade: oportunidade,
      p_apolice: apoliceId,
    })
    revalidatePath('/comercial', 'layout')
  }

  atualizar(apoliceId, dados.cliente_id)
  redirect(`/apolices/${apoliceId}?salvo=${id ? '1' : 'novo'}${id ? '' : '&aba=itens'}`)
}

type Supa = Awaited<ReturnType<typeof criarClienteServidor>>

async function copiarItens(supabase: Supa, origemId: string, destinoId: string) {
  const { data: itens } = await supabase
    .from('itens_apolice')
    .select('id, bem_id, descricao, dados')
    .eq('apolice_id', origemId)
    .eq('ativo', true)
  const { data: coberturas } = await supabase
    .from('coberturas')
    .select('item_id, nome, lmi, franquia, premio')
    .eq('apolice_id', origemId)
    .eq('ativa', true)
  const mapa = new Map<string, string>()
  for (const i of itens ?? []) {
    const { data } = await supabase
      .from('itens_apolice')
      .insert({ apolice_id: destinoId, bem_id: i.bem_id, descricao: i.descricao, dados: i.dados })
      .select('id')
      .single()
    if (data) mapa.set(i.id, data.id)
  }
  const novas = (coberturas ?? [])
    .filter((c) => !c.item_id || mapa.has(c.item_id))
    .map((c) => ({
      apolice_id: destinoId,
      item_id: c.item_id ? mapa.get(c.item_id)! : null,
      nome: c.nome,
      lmi: c.lmi,
      franquia: c.franquia,
      premio: c.premio,
    }))
  if (novas.length) await supabase.from('coberturas').insert(novas)
}

export async function excluirApolice(id: string): Promise<EstadoApolice> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin')
    return { erro: 'Só o administrador exclui apólices. Cancele por endosso.' }
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase.from('apolices').delete({ count: 'exact' }).eq('id', id)
  if (error || !count)
    return {
      erro:
        error?.code === '23503'
          ? 'Há registros ligados a esta apólice.'
          : 'Não foi possível excluir.',
    }
  revalidatePath('/apolices')
  return { ok: true }
}

/** Percentuais sugeridos pela regra de comissão (Módulo 3). */
export async function sugerirComissao(
  seguradoraId: string,
  ramoId: string,
  produtoId?: string | null,
) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(seguradoraId).success || !z.uuid().safeParse(ramoId).success) return null
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .rpc('regra_comissao_aplicavel', {
      p_seguradora_id: seguradoraId,
      p_ramo_id: ramoId,
      ...(produtoId && z.uuid().safeParse(produtoId).success ? { p_produto_id: produtoId } : {}),
    })
    .single()
  return data
    ? {
        percentualComissao: data.percentual_comissao,
        percentualParceiro: data.percentual_parceiro,
        parceiroId: data.parceiro_id,
      }
    : null
}

/** Busca rápida (Ctrl+K): número da apólice, proposta, cliente ou placa. */
export async function buscarApolicesRapido(termo: string) {
  await obterUsuarioAtual()
  if (termo.trim().length < 2) return []
  const supabase = await criarClienteServidor()
  const { data } = await supabase.rpc('buscar_apolices', { p_termo: termo, p_limite: 6 })
  return (data ?? []).map((a) => ({
    id: a.id,
    numero:
      a.numero_apolice ?? (a.numero_proposta ? `Proposta ${a.numero_proposta}` : 'Sem número'),
    cliente: a.cliente_nome,
    seguradora: a.seguradora,
    ramo: a.ramo,
  }))
}

// ------------------------------------------------------------------------------------
// Itens, coberturas e averbações
// ------------------------------------------------------------------------------------
const PARTES = {
  itens_apolice: itemSchema,
  coberturas: coberturaSchema,
  averbacoes: averbacaoSchema,
} as const
export type ParteApolice = keyof typeof PARTES

export async function salvarParte(
  parte: ParteApolice,
  apoliceId: string,
  id: string | null,
  _: EstadoApolice,
  formData: FormData,
): Promise<EstadoApolice> {
  if (!(parte in PARTES)) return { erro: 'Inválido.' }
  await obterUsuarioAtual()
  const entrada = { ...Object.fromEntries(formData), apolice_id: apoliceId }
  const v = PARTES[parte].safeParse(entrada)
  if (!v.success) return { campos: errosPorCampo(v.error) }
  const supabase = await criarClienteServidor()
  const registro = { ...v.data } as Record<string, unknown>
  if (parte === 'itens_apolice') {
    // Dados do bem copiados para o item (ficam mesmo se o bem mudar depois).
    registro.dados = Object.fromEntries(
      Object.entries(Object.fromEntries(formData))
        .filter(([k, val]) => k.startsWith('dado_') && String(val).trim())
        .map(([k, val]) => [k.slice(5), String(val).trim()]),
    )
  }
  const tabela = supabase.from(parte)
  const { error } = id
    ? await tabela.update(registro as never).eq('id', id)
    : await tabela.insert(registro as never)
  if (error) {
    if (parte === 'averbacoes' && error.code === '23505')
      return { erro: 'Já existe averbação para essa competência.' }
    return {
      erro:
        error.code === '23514' && parte === 'averbacoes'
          ? 'Averbação só vale para apólice aberta.'
          : mensagem(error.code),
    }
  }
  atualizar(apoliceId)
  return { ok: true }
}

export async function excluirParte(
  parte: ParteApolice,
  apoliceId: string,
  id: string,
): Promise<EstadoApolice> {
  if (!(parte in PARTES)) return { erro: 'Inválido.' }
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase.from(parte).delete({ count: 'exact' }).eq('id', id)
  if (error || !count) return { erro: 'Não foi possível excluir.' }
  atualizar(apoliceId)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Endossos
// ------------------------------------------------------------------------------------
export async function salvarEndosso(
  apoliceId: string,
  id: string | null,
  _: EstadoApolice,
  formData: FormData,
): Promise<EstadoApolice> {
  await obterUsuarioAtual()
  const v = endossoSchema.safeParse({ ...Object.fromEntries(formData), apolice_id: apoliceId })
  if (!v.success) return { campos: errosPorCampo(v.error) }
  const supabase = await criarClienteServidor()

  // Endosso já aplicado não muda mais o que altera (só dados como número e valores).
  let registro: Record<string, unknown> = v.data
  if (id) {
    const { data: atual } = await supabase
      .from('endossos')
      .select('aplicado_em')
      .eq('id', id)
      .maybeSingle()
    if (atual?.aplicado_em) {
      const { mudancas: _m, tipo: _t, ...resto } = v.data
      void _m
      void _t
      registro = { ...resto, status: 'emitido' }
    }
  }
  const tabela = supabase.from('endossos')
  const { data, error } = id
    ? await tabela
        .update(registro as never)
        .eq('id', id)
        .select('id, status')
        .single()
    : await tabela
        .insert(registro as never)
        .select('id, status')
        .single()
  if (error || !data) return { erro: mensagem(error?.code) }
  if (data.status === 'emitido') {
    const { error: erroAplicar } = await supabase.rpc('aplicar_endosso', { p_endosso_id: data.id })
    if (erroAplicar)
      return { erro: 'Endosso salvo, mas não foi possível aplicar as mudanças na apólice.' }
  }
  atualizar(apoliceId)
  return { ok: true }
}

export async function excluirEndosso(apoliceId: string, id: string): Promise<EstadoApolice> {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data } = await supabase.from('endossos').select('aplicado_em').eq('id', id).maybeSingle()
  if (data?.aplicado_em)
    return { erro: 'Endosso emitido não pode ser excluído: ele já alterou a apólice.' }
  const { error, count } = await supabase.from('endossos').delete({ count: 'exact' }).eq('id', id)
  if (error || !count) return { erro: 'Não foi possível excluir.' }
  atualizar(apoliceId)
  return { ok: true }
}
