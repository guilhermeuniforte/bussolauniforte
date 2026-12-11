'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { sincronizarSeConectado } from '@/integrations/email/outlook/sincronizar'
import {
  compromissoSchema,
  dataMuitoNoPassado,
  intervaloCompromisso,
  tarefaSchema,
} from './esquemas'

/** Leva a mudança ao Outlook do dono logo depois de responder (se ele tiver conectado). */
const avisarOutlook = (donoId: string | null | undefined) => {
  if (donoId) after(() => sincronizarSeConectado(donoId).catch(() => undefined))
}

export type EstadoAgenda = {
  ok?: boolean
  erro?: string
  campos?: Record<string, string>
  /** Compromisso novo com data bem no passado: pede um segundo clique (provável ano errado). */
  confirmarPassado?: boolean
}

function mensagem(codigo?: string) {
  if (codigo === '42501') return 'Sem permissão para este registro.'
  if (codigo === '23514') return 'Valor fora do permitido.'
  return 'Não foi possível salvar. Tente de novo.'
}

const atualizar = (clienteId?: string | null) => {
  revalidatePath('/agenda', 'layout')
  if (clienteId) revalidatePath(`/clientes/${clienteId}`)
}

// ------------------------------------------------------------------------------------
// Tarefas
// ------------------------------------------------------------------------------------
export async function salvarTarefa(
  id: string | null,
  _: EstadoAgenda,
  formData: FormData,
): Promise<EstadoAgenda> {
  await obterUsuarioAtual()
  const d = tarefaSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { participantes: outras, ...dados } = d.data
  const { data: salva, error } = id
    ? await supabase.from('tarefas').update(dados).eq('id', id).select('id').maybeSingle()
    : await supabase.from('tarefas').insert(dados).select('id').single()
  if (error || !salva) return { erro: mensagem(error?.code ?? '42501') }
  // Outras pessoas (Módulo 29B): o responsável não entra na lista.
  const participantes = [...new Set(outras)].filter((u) => u !== dados.responsavel_id)
  const { data: atuais } = await supabase
    .from('tarefa_participantes')
    .select('usuario_id')
    .eq('tarefa_id', salva.id)
  const atuaisIds = (atuais ?? []).map((a) => a.usuario_id)
  const sair = atuaisIds.filter((u) => !participantes.includes(u))
  const entrar = participantes.filter((u) => !atuaisIds.includes(u))
  if (sair.length)
    await supabase
      .from('tarefa_participantes')
      .delete()
      .eq('tarefa_id', salva.id)
      .in('usuario_id', sair)
  if (entrar.length)
    await supabase
      .from('tarefa_participantes')
      .insert(entrar.map((usuario_id) => ({ tarefa_id: salva.id, usuario_id })))
  atualizar(dados.cliente_id)
  if (dados.compromisso_id) revalidatePath(`/agenda/${dados.compromisso_id}`)
  return { ok: true }
}

export async function mudarStatusTarefa(id: string, status: string): Promise<EstadoAgenda> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Tarefa inválida.' }
  if (!['aberta', 'em_andamento', 'concluida', 'cancelada'].includes(status))
    return { erro: 'Situação inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('tarefas')
    .update({ status })
    .eq('id', id)
    .select('cliente_id, compromisso_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.cliente_id)
  if (data.compromisso_id) revalidatePath(`/agenda/${data.compromisso_id}`)
  return { ok: true }
}

export async function excluirTarefa(id: string): Promise<EstadoAgenda> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Tarefa inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('tarefas')
    .delete()
    .eq('id', id)
    .select('cliente_id')
    .maybeSingle()
  if (error) return { erro: mensagem(error.code) }
  if (!data)
    return { erro: 'Só quem criou a tarefa (ou o administrador) pode excluir. Você pode cancelar.' }
  atualizar(data.cliente_id)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Agenda
// ------------------------------------------------------------------------------------
export async function salvarCompromisso(
  id: string | null,
  _: EstadoAgenda,
  formData: FormData,
): Promise<EstadoAgenda> {
  const perfil = await obterUsuarioAtual()
  const d = compromissoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const privado = d.data.tipo === 'pessoal'
  if (privado && d.data.dono_id !== perfil.id)
    return {
      erro: 'Compromisso particular só na sua própria agenda.',
      campos: { dono_id: 'Escolha a sua agenda.' },
    }
  const { inicio, fim } = intervaloCompromisso(d.data)
  if (!id && dataMuitoNoPassado(inicio) && formData.get('confirmar_passado') !== '1') {
    const [ano, mes, dia] = d.data.data.split('-')
    return {
      confirmarPassado: true,
      erro: `A data ${dia}/${mes}/${ano} já passou. Confira o ano: compromissos antigos não aparecem na semana atual nem vão para o Outlook. Se a data estiver certa, clique em Salvar de novo.`,
      campos: { data: 'Data no passado: confira o ano.' },
    }
  }
  const linha = {
    titulo: d.data.titulo,
    tipo: d.data.tipo,
    privado,
    dono_id: d.data.dono_id,
    inicio,
    fim,
    dia_inteiro: d.data.dia_inteiro,
    local: d.data.local,
    link: d.data.link,
    descricao: d.data.descricao,
    cliente_id: privado ? null : d.data.cliente_id,
    oportunidade_id: privado ? null : d.data.oportunidade_id,
    lembrete_minutos: d.data.lembrete_minutos,
  }
  const supabase = await criarClienteServidor()
  let compromissoId = id
  if (id) {
    const { error } = await supabase.from('compromissos').update(linha).eq('id', id)
    if (error) return { erro: mensagem(error.code) }
  } else {
    const { data, error } = await supabase.from('compromissos').insert(linha).select('id').single()
    if (error || !data) return { erro: mensagem(error?.code) }
    compromissoId = data.id
  }
  // Participantes (compromisso particular não tem).
  const participantes = privado ? [] : d.data.participantes.filter((p) => p !== d.data.dono_id)
  const { data: atuais } = await supabase
    .from('compromisso_participantes')
    .select('usuario_id')
    .eq('compromisso_id', compromissoId!)
  const atuaisIds = (atuais ?? []).map((a) => a.usuario_id)
  const sair = atuaisIds.filter((u) => !participantes.includes(u))
  const entrar = participantes.filter((u) => !atuaisIds.includes(u))
  if (sair.length)
    await supabase
      .from('compromisso_participantes')
      .delete()
      .eq('compromisso_id', compromissoId!)
      .in('usuario_id', sair)
  if (entrar.length)
    await supabase
      .from('compromisso_participantes')
      .insert(entrar.map((usuario_id) => ({ compromisso_id: compromissoId!, usuario_id })))
  atualizar(linha.cliente_id)
  avisarOutlook(linha.dono_id)
  redirect(`/agenda/${compromissoId}?salvo=${id ? '1' : 'novo'}`)
}

export async function salvarPautaAta(
  id: string,
  pauta: string,
  ata: string,
): Promise<EstadoAgenda> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Compromisso inválido.' }
  if (pauta.length > 5000 || ata.length > 20000) return { erro: 'Texto muito longo.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('compromissos')
    .update({ pauta: pauta.trim() || null, ata: ata.trim() || null })
    .eq('id', id)
    .select('id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  revalidatePath(`/agenda/${id}`)
  avisarOutlook(
    (await supabase.from('compromissos').select('dono_id').eq('id', id).maybeSingle()).data
      ?.dono_id,
  )
  return { ok: true }
}

export async function cancelarCompromisso(id: string, cancelado: boolean): Promise<EstadoAgenda> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Compromisso inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('compromissos')
    .update({ cancelado })
    .eq('id', id)
    .select('cliente_id, dono_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.cliente_id)
  avisarOutlook(data.dono_id)
  return { ok: true }
}

export async function excluirCompromisso(id: string): Promise<EstadoAgenda> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Compromisso inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('compromissos')
    .delete()
    .eq('id', id)
    .select('cliente_id, dono_id')
    .maybeSingle()
  if (error) return { erro: mensagem(error.code) }
  if (!data) return { erro: 'Só o dono da agenda (ou o administrador) pode excluir.' }
  atualizar(data.cliente_id)
  avisarOutlook(data.dono_id)
  redirect('/agenda')
}
