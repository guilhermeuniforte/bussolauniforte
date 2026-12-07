'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { lancamentoSchema, metaSchema } from './esquemas'

export type EstadoMeta = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo?: string) {
  if (codigo === '42501') return 'Sem permissão para este registro.'
  if (codigo === '23514') return 'Valor fora do permitido.'
  return 'Não foi possível salvar. Tente de novo.'
}

const uuid = (v: string) => z.uuid().safeParse(v).success

export async function salvarMeta(
  id: string | null,
  _: EstadoMeta,
  formData: FormData,
): Promise<EstadoMeta> {
  await obterUsuarioAtual()
  const d = metaSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const r = id
    ? await supabase.from('metas').update(d.data).eq('id', id).select('id').maybeSingle()
    : await supabase.from('metas').insert(d.data).select('id').single()
  if (r.error || !r.data) return { erro: mensagem(r.error?.code ?? '42501') }
  revalidatePath('/metas')
  return { ok: true }
}

export async function alternarMetaAtiva(id: string, ativa: boolean): Promise<EstadoMeta> {
  await obterUsuarioAtual()
  if (!uuid(id)) return { erro: 'Meta inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('metas')
    .update({ ativa })
    .eq('id', id)
    .select('id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  revalidatePath('/metas')
  return { ok: true }
}

export async function excluirMeta(id: string): Promise<EstadoMeta> {
  await obterUsuarioAtual()
  if (!uuid(id)) return { erro: 'Meta inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.from('metas').delete().eq('id', id).select('id')
  if (error) return { erro: mensagem(error.code) }
  if (!data?.length) return { erro: 'Só quem criou a meta (ou o administrador) pode excluí-la.' }
  revalidatePath('/metas')
  return { ok: true }
}

export async function lancarNaMeta(
  metaId: string,
  _: EstadoMeta,
  formData: FormData,
): Promise<EstadoMeta> {
  await obterUsuarioAtual()
  const d = lancamentoSchema.safeParse({ ...Object.fromEntries(formData), meta_id: metaId })
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('meta_lancamentos').insert(d.data)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/metas')
  return { ok: true }
}

export async function excluirLancamento(id: string): Promise<EstadoMeta> {
  await obterUsuarioAtual()
  if (!uuid(id)) return { erro: 'Lançamento inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.from('meta_lancamentos').delete().eq('id', id).select('id')
  if (error) return { erro: mensagem(error.code) }
  if (!data?.length) return { erro: 'Só quem lançou (ou o administrador) pode excluir.' }
  revalidatePath('/metas')
  return { ok: true }
}

export async function lancamentosDaMeta(metaId: string) {
  await obterUsuarioAtual()
  if (!uuid(metaId)) return []
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('meta_lancamentos')
    .select('id, data, valor, descricao, usuario_id, perfis(nome)')
    .eq('meta_id', metaId)
    .order('data', { ascending: false })
    .order('criado_em', { ascending: false })
    .limit(200)
  return data ?? []
}
