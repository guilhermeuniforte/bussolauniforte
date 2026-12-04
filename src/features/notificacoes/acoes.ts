'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { inscricaoSchema, preferenciasSchema } from './esquemas'

export type ItemNotificacao = {
  id: string
  tipo: string
  titulo: string
  mensagem: string | null
  link: string | null
  lida: boolean
  criado_em: string
}

/** Últimos avisos do usuário + quantos não lidos (para o sino). */
export async function listarNotificacoes(limite = 15) {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const [lista, naoLidas] = await Promise.all([
    supabase
      .from('notificacoes')
      .select('id, tipo, titulo, mensagem, link, lida, criado_em')
      .eq('usuario_id', perfil.id)
      .order('criado_em', { ascending: false })
      .limit(Math.min(Math.max(limite, 1), 100)),
    supabase
      .from('notificacoes')
      .select('id', { count: 'exact', head: true })
      .eq('usuario_id', perfil.id)
      .eq('lida', false),
  ])
  return { itens: (lista.data ?? []) as ItemNotificacao[], naoLidas: naoLidas.count ?? 0 }
}

export async function marcarLidas(ids?: string[]) {
  await obterUsuarioAtual()
  const validos = ids?.filter((i) => z.uuid().safeParse(i).success)
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc(
    'marcar_notificacoes_lidas',
    validos ? { p_ids: validos } : {},
  )
  revalidatePath('/notificacoes')
  return { ok: !error }
}

export type EstadoPreferencias = { ok?: boolean; erro?: string; campos?: Record<string, string> }

export async function salvarPreferencias(
  _: EstadoPreferencias,
  formData: FormData,
): Promise<EstadoPreferencias> {
  const perfil = await obterUsuarioAtual()
  const d = preferenciasSchema.safeParse({
    push_ativo: formData.get('push_ativo'),
    tipos_ligados: formData.getAll('tipos_ligados'),
    silencio_ativo: formData.get('silencio_ativo'),
    silencio_inicio: formData.get('silencio_inicio'),
    silencio_fim: formData.get('silencio_fim'),
  })
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('preferencias_notificacao')
    .upsert({ usuario_id: perfil.id, ...d.data }, { onConflict: 'usuario_id' })
  if (error) return { erro: 'Não foi possível salvar. Tente de novo.' }
  revalidatePath('/notificacoes/preferencias')
  return { ok: true }
}

/** Guarda o aparelho que aceitou receber notificações. */
export async function registrarAparelho(entrada: {
  endpoint: string
  p256dh: string
  auth: string
  aparelho: string
}) {
  await obterUsuarioAtual()
  const d = inscricaoSchema.safeParse(entrada)
  if (!d.success) return { erro: 'Não foi possível ativar neste aparelho.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('registrar_push', {
    p_endpoint: d.data.endpoint,
    p_p256dh: d.data.p256dh,
    p_auth: d.data.auth,
    p_aparelho: d.data.aparelho,
  })
  if (error) return { erro: 'Não foi possível ativar neste aparelho.' }
  revalidatePath('/notificacoes/preferencias')
  return { ok: true }
}

export async function removerAparelho(entrada: { id?: string; endpoint?: string }) {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  let consulta = supabase.from('push_inscricoes').delete().eq('usuario_id', perfil.id)
  if (entrada.id && z.uuid().safeParse(entrada.id).success) consulta = consulta.eq('id', entrada.id)
  else if (entrada.endpoint) consulta = consulta.eq('endpoint', entrada.endpoint)
  else return { erro: 'Aparelho inválido.' }
  const { error } = await consulta
  revalidatePath('/notificacoes/preferencias')
  return error ? { erro: 'Não foi possível remover.' } : { ok: true }
}

export async function enviarTeste() {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('notificacao_teste')
  if (error) return { erro: 'Não foi possível enviar o teste.' }
  revalidatePath('/notificacoes')
  return {
    ok: true,
    aviso: data
      ? 'Teste enviado. Deve chegar em alguns segundos nos aparelhos ativados.'
      : 'O aviso apareceu no sino, mas o envio para o aparelho não está configurado neste ambiente.',
  }
}

/** Chave pública do Web Push (não é segredo; o navegador precisa dela para se inscrever). */
export async function chavePublicaPush() {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data } = await supabase.rpc('chave_publica_push')
  return data ?? null
}
