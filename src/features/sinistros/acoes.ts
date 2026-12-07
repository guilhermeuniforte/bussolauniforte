'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import {
  etapaSinistroSchema,
  itemModeloSchema,
  sinistroSchema,
  tipoSinistroSchema,
} from './esquemas'

export type EstadoSinistro = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo?: string) {
  if (codigo === '42501') return 'Sem permissão para este registro.'
  if (codigo === '23505') return 'Já existe um cadastro com esse nome.'
  if (codigo === '23503') return 'Em uso: não pode ser excluído (desative).'
  if (codigo === '23514') return 'Valor fora do permitido.'
  return 'Não foi possível salvar. Tente de novo.'
}

const uuid = (v: string) => z.uuid().safeParse(v).success

function atualizar(id?: string | null, clienteId?: string | null) {
  revalidatePath('/sinistros', 'layout')
  if (id) revalidatePath(`/sinistros/${id}`)
  if (clienteId) revalidatePath(`/clientes/${clienteId}`)
}

// ------------------------------------------------------------------------------------
// Processo
// ------------------------------------------------------------------------------------
export async function salvarSinistro(
  id: string | null,
  _: EstadoSinistro,
  formData: FormData,
): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  const d = sinistroSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const r = id
    ? await supabase
        .from('sinistros')
        .update(d.data)
        .eq('id', id)
        .select('id, cliente_id')
        .maybeSingle()
    : await supabase.from('sinistros').insert(d.data).select('id, cliente_id').single()
  if (r.error || !r.data) return { erro: mensagem(r.error?.code ?? '42501') }
  atualizar(r.data.id, r.data.cliente_id)
  redirect(`/sinistros/${r.data.id}?salvo=${id ? '1' : 'novo'}`)
}

export async function mudarEtapaSinistro(entrada: {
  id: string
  etapa: string
  motivo_negativa?: string | null
  valor_indenizado?: number | null
}): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  const d = etapaSinistroSchema.safeParse(entrada)
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Dados inválidos.' }
  const mudanca: { etapa: string; motivo_negativa?: string | null; valor_indenizado?: number } = {
    etapa: d.data.etapa,
  }
  if (d.data.etapa === 'negado') mudanca.motivo_negativa = d.data.motivo_negativa
  if (d.data.etapa === 'indenizado' && d.data.valor_indenizado)
    mudanca.valor_indenizado = d.data.valor_indenizado
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('sinistros')
    .update(mudanca)
    .eq('id', d.data.id)
    .select('cliente_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(d.data.id, data.cliente_id)
  return { ok: true }
}

export async function registrarAndamento(
  sinistroId: string,
  texto: string,
): Promise<EstadoSinistro> {
  const perfil = await obterUsuarioAtual()
  const t = texto.trim()
  if (!uuid(sinistroId)) return { erro: 'Sinistro inválido.' }
  if (t.length < 2 || t.length > 3000)
    return { erro: 'Escreva o andamento (até 3.000 caracteres).' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('sinistro_andamentos')
    .insert({ sinistro_id: sinistroId, texto: t, usuario_id: perfil.id })
  if (error) return { erro: mensagem(error.code) }
  atualizar(sinistroId)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Checklist do processo
// ------------------------------------------------------------------------------------
export async function mudarItemChecklist(
  itemId: string,
  mudanca: { status?: string; documento_id?: string | null },
): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  if (!uuid(itemId)) return { erro: 'Item inválido.' }
  if (mudanca.status && !['pendente', 'recebido', 'enviado', 'dispensado'].includes(mudanca.status))
    return { erro: 'Situação inválida.' }
  if (mudanca.documento_id && !uuid(mudanca.documento_id)) return { erro: 'Documento inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('sinistro_checklist')
    .update(mudanca)
    .eq('id', itemId)
    .select('sinistro_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.sinistro_id)
  return { ok: true }
}

export async function adicionarItemChecklist(
  sinistroId: string,
  documento: string,
  obrigatorio: boolean,
): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  const t = documento.trim()
  if (!uuid(sinistroId)) return { erro: 'Sinistro inválido.' }
  if (t.length < 2 || t.length > 160) return { erro: 'Descreva o documento.' }
  const supabase = await criarClienteServidor()
  const { data: ultimo } = await supabase
    .from('sinistro_checklist')
    .select('ordem')
    .eq('sinistro_id', sinistroId)
    .order('ordem', { ascending: false })
    .limit(1)
    .maybeSingle()
  const { error } = await supabase.from('sinistro_checklist').insert({
    sinistro_id: sinistroId,
    documento: t,
    obrigatorio,
    ordem: (ultimo?.ordem ?? 0) + 10,
  })
  if (error) return { erro: mensagem(error.code) }
  atualizar(sinistroId)
  return { ok: true }
}

export async function excluirItemChecklist(itemId: string): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  if (!uuid(itemId)) return { erro: 'Item inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('sinistro_checklist')
    .delete()
    .eq('id', itemId)
    .select('sinistro_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  atualizar(data.sinistro_id)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Configuração: tipos e checklist padrão
// ------------------------------------------------------------------------------------
export async function salvarTipoSinistro(
  id: string | null,
  _: EstadoSinistro,
  formData: FormData,
): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  const d = tipoSinistroSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { error } = id
    ? await supabase.from('tipos_sinistro').update(d.data).eq('id', id)
    : await supabase.from('tipos_sinistro').insert(d.data)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/sinistros/configuracao')
  return { ok: true }
}

export async function excluirTipoSinistro(id: string): Promise<EstadoSinistro> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin')
    return { erro: 'Só o administrador exclui. Você pode desativar o tipo.' }
  if (!uuid(id)) return { erro: 'Tipo inválido.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('tipos_sinistro').delete().eq('id', id)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/sinistros/configuracao')
  return { ok: true }
}

export async function salvarItemModelo(
  id: string | null,
  _: EstadoSinistro,
  formData: FormData,
): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  const d = itemModeloSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  if (id) {
    const { error } = await supabase
      .from('checklist_sinistro_modelo')
      .update({ documento: d.data.documento, obrigatorio: d.data.obrigatorio })
      .eq('id', id)
    if (error) return { erro: mensagem(error.code) }
  } else {
    const { data: ultimo } = await supabase
      .from('checklist_sinistro_modelo')
      .select('ordem')
      .eq('tipo_sinistro_id', d.data.tipo_sinistro_id)
      .order('ordem', { ascending: false })
      .limit(1)
      .maybeSingle()
    const { error } = await supabase
      .from('checklist_sinistro_modelo')
      .insert({ ...d.data, ordem: (ultimo?.ordem ?? 0) + 10 })
    if (error) return { erro: mensagem(error.code) }
  }
  revalidatePath('/sinistros/configuracao')
  return { ok: true }
}

export async function excluirItemModelo(id: string): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  if (!uuid(id)) return { erro: 'Item inválido.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('checklist_sinistro_modelo').delete().eq('id', id)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/sinistros/configuracao')
  return { ok: true }
}

/** Sobe ou desce um documento na ordem do checklist padrão. */
export async function moverItemModelo(
  id: string,
  direcao: 'subir' | 'descer',
): Promise<EstadoSinistro> {
  await obterUsuarioAtual()
  if (!uuid(id)) return { erro: 'Item inválido.' }
  const supabase = await criarClienteServidor()
  const { data: item } = await supabase
    .from('checklist_sinistro_modelo')
    .select('id, tipo_sinistro_id, ordem')
    .eq('id', id)
    .maybeSingle()
  if (!item) return { erro: 'Item não encontrado.' }
  const { data: lista } = await supabase
    .from('checklist_sinistro_modelo')
    .select('id, ordem')
    .eq('tipo_sinistro_id', item.tipo_sinistro_id)
    .order('ordem')
    .order('criado_em')
  const itens = lista ?? []
  const i = itens.findIndex((x) => x.id === id)
  const j = direcao === 'subir' ? i - 1 : i + 1
  if (i < 0 || j < 0 || j >= itens.length) return { ok: true }
  ;[itens[i], itens[j]] = [itens[j], itens[i]]
  // Renumera de 10 em 10 (só os que mudaram).
  for (const [k, x] of itens.entries()) {
    if (x.ordem !== (k + 1) * 10) {
      const { error } = await supabase
        .from('checklist_sinistro_modelo')
        .update({ ordem: (k + 1) * 10 })
        .eq('id', x.id)
      if (error) return { erro: mensagem(error.code) }
    }
  }
  revalidatePath('/sinistros/configuracao')
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Apoio ao formulário
// ------------------------------------------------------------------------------------
export type ApoliceOpcao = {
  id: string
  numero: string
  ramo_id: string
  ramo: string
  seguradora: string
  vigencia: string
  itens: { id: string; descricao: string }[]
}

/** Apólices do cliente (vigentes primeiro) com os itens, para abrir o sinistro. */
export async function apolicesParaSinistro(clienteId: string): Promise<ApoliceOpcao[]> {
  await obterUsuarioAtual()
  if (!uuid(clienteId)) return []
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('apolices')
    .select(
      'id, numero_apolice, numero_proposta, ramo_id, inicio_vigencia, fim_vigencia, ramos(nome), seguradoras(nome), itens_apolice(id, descricao, ativo)',
    )
    .eq('cliente_id', clienteId)
    .order('fim_vigencia', { ascending: false })
    .limit(100)
  return (data ?? []).map((a) => ({
    id: a.id,
    numero: a.numero_apolice ?? a.numero_proposta ?? 'Sem número',
    ramo_id: a.ramo_id,
    ramo: a.ramos?.nome ?? '',
    seguradora: a.seguradoras?.nome ?? '',
    vigencia: `${a.inicio_vigencia.split('-').reverse().join('/')} a ${a.fim_vigencia.split('-').reverse().join('/')}`,
    itens: (a.itens_apolice ?? [])
      .filter((i) => i.ativo)
      .map((i) => ({ id: i.id, descricao: i.descricao })),
  }))
}
