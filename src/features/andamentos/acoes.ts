'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import {
  notaAndamentoSchema,
  novoAndamentoSchema,
  situacaoAndamentoSchema,
  vincularAndamentoSchema,
} from './esquemas'

export type EstadoAndamento = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo?: string, texto?: string) {
  if (codigo === '42501') return 'Sem permissão para este caso.'
  if (codigo === '22023' && texto) return texto
  return 'Não foi possível salvar. Tente de novo.'
}

const texto = (f: FormData, campo: string) => {
  const v = f.get(campo)
  return typeof v === 'string' ? v : undefined
}

const atualizar = (id?: string) => {
  revalidatePath('/andamentos')
  revalidatePath('/')
  if (id) revalidatePath(`/andamentos/${id}`)
}

/** Novo caso à mão (abre a ficha dele). */
export async function criarAndamento(
  _: EstadoAndamento,
  formData: FormData,
): Promise<EstadoAndamento> {
  await obterUsuarioAtual()
  const d = novoAndamentoSchema.safeParse({
    tipo: texto(formData, 'tipo'),
    titulo: texto(formData, 'titulo'),
    referencia: texto(formData, 'referencia'),
    nota: texto(formData, 'nota'),
  })
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('andamento_criar', {
    p_tipo: d.data.tipo,
    p_titulo: d.data.titulo,
    p_referencia: d.data.referencia,
    p_nota: d.data.nota,
  })
  if (error || !data) return { erro: mensagem(error?.code, error?.message) }
  atualizar()
  redirect(`/andamentos/${data}`)
}

/** Anotação no histórico. */
export async function anotarAndamento(
  _: EstadoAndamento,
  formData: FormData,
): Promise<EstadoAndamento> {
  await obterUsuarioAtual()
  const d = notaAndamentoSchema.safeParse({
    id: texto(formData, 'id'),
    texto: texto(formData, 'texto'),
  })
  if (!d.success) return { erro: 'Confira o texto.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('andamento_anotar', {
    p_id: d.data.id,
    p_texto: d.data.texto,
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar(d.data.id)
  return { ok: true }
}

/** Vincula o caso a uma apólice, sinistro ou cliente. */
export async function vincularAndamento(
  _: EstadoAndamento,
  formData: FormData,
): Promise<EstadoAndamento> {
  await obterUsuarioAtual()
  const d = vincularAndamentoSchema.safeParse({
    id: texto(formData, 'id'),
    referencia: texto(formData, 'referencia'),
  })
  if (!d.success) return { erro: 'Confira o número.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('andamento_vincular', {
    p_id: d.data.id,
    p_referencia: d.data.referencia,
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar(d.data.id)
  return { ok: true }
}

/** Encerra ou reabre. */
export async function mudarSituacaoAndamento(entrada: {
  id: string
  situacao: 'aberto' | 'encerrado'
}): Promise<EstadoAndamento> {
  await obterUsuarioAtual()
  const d = situacaoAndamentoSchema.safeParse(entrada)
  if (!d.success) return { erro: 'Confira os dados.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('andamento_situacao', {
    p_id: d.data.id,
    p_situacao: d.data.situacao,
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar(d.data.id)
  return { ok: true }
}

const idSchema = z.uuid()

/** Remove o caso inteiro (com o histórico). */
export async function excluirAndamento(id: string): Promise<EstadoAndamento> {
  await obterUsuarioAtual()
  if (!idSchema.safeParse(id).success) return { erro: 'Caso inválido.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('andamento_excluir', { p_id: id })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar(id)
  return { ok: true }
}

/** Remove um item do histórico. */
export async function excluirMovimento(id: string, casoId: string): Promise<EstadoAndamento> {
  await obterUsuarioAtual()
  if (!idSchema.safeParse(id).success) return { erro: 'Item inválido.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('andamento_excluir_movimento', { p_id: id })
  if (error) return { erro: mensagem(error.code, error.message) }
  atualizar(casoId)
  return { ok: true }
}
