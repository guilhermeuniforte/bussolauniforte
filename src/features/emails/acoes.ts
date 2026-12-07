'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export type EstadoEmail = { ok?: boolean; erro?: string }

/** Desfaz as ações automáticas de um e-mail (documento vai para a lixeira, endosso/sinistro saem). */
export async function desfazerEmail(id: string): Promise<EstadoEmail> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'E-mail inválido.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('email_desfazer', { p_id: id })
  if (error)
    return { erro: error.code === '42501' ? 'Sem permissão.' : 'Não foi possível desfazer.' }
  revalidatePath('/emails')
  return { ok: true }
}

/** "Já resolvi": tira o e-mail da lista de pendentes. */
export async function resolverEmail(id: string): Promise<EstadoEmail> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'E-mail inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('emails_processados')
    .update({ situacao: 'resolvido' })
    .eq('id', id)
    .eq('situacao', 'pendente')
    .select('id')
  if (error || !data?.length) return { erro: 'Não foi possível marcar.' }
  revalidatePath('/emails')
  return { ok: true }
}
