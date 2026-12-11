'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo, type EstadoFormulario } from '@/features/auth/esquemas'
import { ehTema, type Tema } from '@/features/tema/tema'

const nomeSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o seu nome.').max(120, 'Nome muito longo.'),
})

export async function salvarNome(
  _: EstadoFormulario & { ok?: boolean },
  formData: FormData,
): Promise<EstadoFormulario & { ok?: boolean }> {
  const perfil = await obterUsuarioAtual()
  const dados = nomeSchema.safeParse(Object.fromEntries(formData))
  if (!dados.success) return { campos: errosPorCampo(dados.error) }

  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('perfis')
    .update({ nome: dados.data.nome })
    .eq('id', perfil.id)
  if (error) return { erro: 'Não foi possível salvar. Tente de novo.' }

  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function salvarTema(tema: Tema): Promise<{ erro?: string }> {
  if (!ehTema(tema)) return { erro: 'Tema inválido.' }
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('perfis').update({ tema }).eq('id', perfil.id)
  return error ? { erro: 'Não foi possível salvar o tema.' } : {}
}

/** Grava (ou tira, com null) a foto do perfil. O arquivo já foi enviado pelo navegador. */
export async function definirFoto(caminho: string | null): Promise<{ erro?: string }> {
  const perfil = await obterUsuarioAtual()
  if (caminho !== null && !new RegExp(`^${perfil.id}/foto-\\d+\\.jpg$`).test(caminho))
    return { erro: 'Foto inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('perfil_definir_foto', {
    p_caminho: caminho as unknown as string,
  })
  if (error) return { erro: 'Não foi possível salvar a foto.' }
  revalidatePath('/', 'layout')
  return {}
}
