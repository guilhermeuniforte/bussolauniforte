'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { ORDEM_JORNADA } from './etapas'

const marcarSchema = z.object({
  cliente: z.uuid(),
  etapa: z.enum(ORDEM_JORNADA as [string, ...string[]]),
})

/** Marca à mão uma etapa do fluxo do seguro (Módulo 41). */
export async function marcarEtapa(
  cliente: string,
  etapa: string,
): Promise<{ ok?: boolean; erro?: string }> {
  await obterUsuarioAtual()
  const dados = marcarSchema.safeParse({ cliente, etapa })
  if (!dados.success) return { erro: 'Etapa inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('jornada_marcar', {
    p_cliente: dados.data.cliente,
    p_etapa: dados.data.etapa,
  })
  if (error) return { erro: 'Não foi possível marcar a etapa.' }
  revalidatePath(`/clientes/${cliente}`)
  return { ok: true }
}

/** Desfaz uma etapa marcada à mão (as que vieram dos e-mails ficam). */
export async function desmarcarEtapa(
  cliente: string,
  id: string,
): Promise<{ ok?: boolean; erro?: string }> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Etapa inválida.' }
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase
    .from('jornada_etapas')
    .delete({ count: 'exact' })
    .eq('id', id)
  if (error || !count) return { erro: 'Só dá para desfazer etapa marcada à mão.' }
  revalidatePath(`/clientes/${cliente}`)
  return { ok: true }
}
