'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export type EstadoConfigIA = { ok?: boolean; erro?: string }

const configIASchema = z.object({
  ligada: z.enum(['sim', 'nao']).transform((v) => v === 'sim'),
  modelo: z.enum(['claude-sonnet-5-5', 'claude-haiku-5-5']),
  cotacao: z
    .string()
    .trim()
    .transform((v) => Number(v.replace(/\./g, '').replace(',', '.')))
    .pipe(z.number().gt(0, 'Informe a cotação.').lt(100, 'Cotação inválida.')),
})

/** Configurações → Jarvis (só admin): liga/desliga a IA, modelo e cotação do dólar. */
export async function salvarConfigIA(
  _: EstadoConfigIA,
  formData: FormData,
): Promise<EstadoConfigIA> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') return { erro: 'Só o administrador altera a IA.' }
  const d = configIASchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Confira os dados.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('ia_salvar_config', {
    p_ligada: d.data.ligada,
    p_modelo: d.data.modelo,
    p_cotacao: d.data.cotacao,
  })
  if (error) return { erro: 'Não foi possível salvar. Tente de novo.' }
  revalidatePath('/configuracoes/jarvis')
  return { ok: true }
}
