'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { marcarFaturasSchema } from './esquemas'

export type EstadoFatura = { ok?: boolean; erro?: string }

function mensagem(codigo?: string, texto?: string) {
  if (codigo === '42501') return 'Sem permissão para estas faturas.'
  if (codigo === '22023' && texto) return texto
  return 'Não foi possível salvar. Tente de novo.'
}

/** Marca uma ou várias faturas (enviada, sem movimento ou de volta a pendente). */
export async function marcarFaturas(
  entrada: z.input<typeof marcarFaturasSchema>,
): Promise<EstadoFatura> {
  await obterUsuarioAtual()
  const d = marcarFaturasSchema.safeParse(entrada)
  if (!d.success) return { erro: 'Confira os dados.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('marcar_faturas', {
    p_apolices: d.data.apolices,
    p_competencia: d.data.competencia,
    p_situacao: d.data.situacao,
    p_observacoes: d.data.observacoes ?? null,
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  revalidatePath('/faturamento')
  revalidatePath('/')
  return { ok: true }
}

/** Tira um e-mail da lista "não identificadas" (não é fatura ou já foi marcada à mão). */
export async function dispensarEmailFatura(id: string): Promise<EstadoFatura> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Confira os dados.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('fatura_fila_dispensar', { p_id: id })
  if (error) return { erro: mensagem(error.code, error.message) }
  revalidatePath('/faturamento')
  return { ok: true }
}

/** Faturas fora do padrão (Módulo 34): marca como conferida (com observação) ou volta para a lista. */
export async function conferirDivergencia(
  id: string,
  conferida: boolean,
  observacao?: string,
): Promise<EstadoFatura> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Confira os dados.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('fatura_conferir_divergencia', {
    p_fatura: id,
    p_conferida: conferida,
    p_observacao: (observacao ?? '').slice(0, 500),
  })
  if (error) return { erro: mensagem(error.code, error.message) }
  revalidatePath('/faturamento')
  return { ok: true }
}
