'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { etapaSchema, observacoesSchema } from './esquemas'

export type EstadoRenovacao = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo?: string) {
  if (codigo === '42501') return 'Sem permissão para esta renovação.'
  if (codigo === '23514') return 'Informe o motivo da perda.'
  return 'Não foi possível salvar. Tente de novo.'
}

const atualizar = (id?: string) => {
  revalidatePath('/renovacoes')
  if (id) revalidatePath(`/renovacoes/${id}`)
}

/** Muda a etapa (arrastar no quadro, menu do cartão ou tela da renovação). */
export async function mudarEtapa(entrada: {
  id: string
  etapa: string
  motivo_perda?: string | null
}): Promise<EstadoRenovacao> {
  await obterUsuarioAtual()
  const d = etapaSchema.safeParse(entrada)
  if (!d.success) return { erro: 'Confira os dados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('renovacoes')
    .update({ etapa: d.data.etapa, motivo_perda: d.data.motivo_perda ?? null })
    .eq('id', d.data.id)
    .select('id')
  if (error) return { erro: mensagem(error.code) }
  if (!data?.length) return { erro: mensagem('42501') }
  atualizar(d.data.id)
  return { ok: true }
}

export async function salvarObservacoes(
  _: EstadoRenovacao,
  formData: FormData,
): Promise<EstadoRenovacao> {
  await obterUsuarioAtual()
  const d = observacoesSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os dados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('renovacoes')
    .update({ observacoes: d.data.observacoes })
    .eq('id', d.data.id)
  if (error) return { erro: mensagem(error.code) }
  atualizar(d.data.id)
  return { ok: true }
}

const ids = z.object({ renovacao: z.uuid(), corretor: z.uuid() })

export async function adicionarResponsavel(
  renovacao: string,
  corretor: string,
): Promise<EstadoRenovacao> {
  await obterUsuarioAtual()
  const d = ids.safeParse({ renovacao, corretor })
  if (!d.success) return { erro: 'Escolha o corretor.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('renovacao_responsaveis')
    .upsert(
      { renovacao_id: d.data.renovacao, corretor_id: d.data.corretor },
      { onConflict: 'renovacao_id,corretor_id', ignoreDuplicates: true },
    )
  if (error) return { erro: mensagem(error.code) }
  atualizar(d.data.renovacao)
  return { ok: true }
}

export async function removerResponsavel(
  renovacao: string,
  corretor: string,
): Promise<EstadoRenovacao> {
  await obterUsuarioAtual()
  const d = ids.safeParse({ renovacao, corretor })
  if (!d.success) return { erro: 'Dados inválidos.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('renovacao_responsaveis')
    .delete()
    .eq('renovacao_id', d.data.renovacao)
    .eq('corretor_id', d.data.corretor)
  if (error) return { erro: mensagem(error.code) }
  atualizar(d.data.renovacao)
  return { ok: true }
}

/** "Acompanhar renovação" na apólice: cria (ou abre) a renovação e vai para ela. */
export async function acompanharRenovacao(apoliceId: string) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(apoliceId).success) return { erro: 'Apólice inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('criar_renovacao', { p_apolice_id: apoliceId })
  if (error || !data) return { erro: mensagem(error?.code) }
  revalidatePath(`/apolices/${apoliceId}`)
  atualizar()
  redirect(`/renovacoes/${data}`)
}

/** Admin: roda a rotina diária na hora (normalmente roda sozinha às 7h). */
export async function rodarRotinaAgora(): Promise<EstadoRenovacao & { resumo?: string }> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') return { erro: 'Só o administrador pode rodar a rotina.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('rotina_renovacoes', {})
  if (error) return { erro: 'Não foi possível rodar a rotina.' }
  const r = data as { renovacoes_criadas?: number; avisos?: number }
  atualizar()
  revalidatePath('/notificacoes')
  return {
    ok: true,
    resumo: `${r.renovacoes_criadas ?? 0} renovação(ões) criada(s) e ${r.avisos ?? 0} aviso(s).`,
  }
}

/** Anotação no histórico da renovação (aba Próximos 90 dias). */
export async function anotarRenovacao(
  apoliceId: string,
  _: EstadoRenovacao,
  formData: FormData,
): Promise<EstadoRenovacao> {
  await obterUsuarioAtual()
  const texto = String(formData.get('texto') ?? '').trim()
  if (!z.uuid().safeParse(apoliceId).success) return { erro: 'Apólice inválida.' }
  if (texto.length < 2) return { campos: { texto: 'Escreva o andamento.' } }
  if (texto.length > 600) return { campos: { texto: 'Máximo de 600 caracteres.' } }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('renovacao_anotar', { p_apolice: apoliceId, p_texto: texto })
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/renovacoes')
  revalidatePath('/andamentos')
  return { ok: true }
}
