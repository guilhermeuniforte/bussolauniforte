'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import {
  cotacaoSchema,
  etapaOportunidadeSchema,
  oportunidadeSchema,
  prospectSchema,
  regraSchema,
} from './esquemas'

export type EstadoComercial = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo?: string, texto?: string) {
  if (codigo === '42501') return 'Sem permissão para este registro.'
  if (codigo === '23514')
    return texto?.includes('motivo') ? 'Informe o motivo da perda.' : 'Valor fora do permitido.'
  if (codigo === '23505') return 'Já existe uma cotação escolhida nesta oportunidade.'
  return 'Não foi possível salvar. Tente de novo.'
}

const atualizar = (id?: string, clienteId?: string | null) => {
  revalidatePath('/comercial', 'layout')
  if (id) revalidatePath(`/comercial/${id}`)
  if (clienteId) revalidatePath(`/clientes/${clienteId}`)
}

/** Origem do prospect no cadastro de clientes (lista menor que a das oportunidades). */
function origemCliente(o: string | null) {
  if (o === 'indicacao' || o === 'site' || o === 'prospeccao') return o
  if (o === 'uniforte') return 'parceiro'
  return o ? 'outro' : null
}

/** Cria ou edita a oportunidade. Na criação, pode cadastrar um prospect junto. */
export async function salvarOportunidade(
  id: string | null,
  _: EstadoComercial,
  formData: FormData,
): Promise<EstadoComercial> {
  const perfil = await obterUsuarioAtual()
  const bruto = Object.fromEntries(formData)
  const v = oportunidadeSchema.safeParse(bruto)
  if (!v.success) return { erro: 'Confira os campos destacados.', campos: errosPorCampo(v.error) }
  const supabase = await criarClienteServidor()
  let clienteId = v.data.cliente_id

  if (!id && !clienteId) {
    const p = prospectSchema.safeParse({
      tipo: bruto.prospect_tipo,
      nome: bruto.prospect_nome,
      telefone: bruto.prospect_telefone,
      email: bruto.prospect_email,
    })
    if (!p.success) {
      const campos = Object.fromEntries(
        Object.entries(errosPorCampo(p.error)).map(([k, m]) => [`prospect_${k}`, m]),
      )
      return { erro: 'Escolha um cliente ou cadastre o prospect.', campos }
    }
    const { data: novo, error } = await supabase
      .from('clientes')
      .insert({
        tipo: p.data.tipo,
        nome: p.data.nome,
        status: 'prospect',
        corretor_responsavel_id: v.data.corretor_id,
        origem: origemCliente(v.data.origem),
      })
      .select('id')
      .single()
    if (error || !novo) return { erro: mensagem(error?.code) }
    clienteId = novo.id
    if (p.data.telefone || p.data.email) {
      await supabase.from('contatos_cliente').insert({
        cliente_id: novo.id,
        nome: p.data.nome.slice(0, 120),
        telefone: p.data.telefone,
        email: p.data.email,
        principal: true,
      })
    }
  }
  if (!clienteId)
    return { erro: 'Escolha o cliente.', campos: { cliente_id: 'Escolha o cliente.' } }

  const { cliente_id: _c, ...dados } = v.data
  void _c
  if (id) {
    const { error } = await supabase
      .from('oportunidades')
      .update({ ...dados, cliente_id: clienteId })
      .eq('id', id)
    if (error) return { erro: mensagem(error.code) }
    atualizar(id, clienteId)
    redirect(`/comercial/${id}?salvo=1`)
  }
  const { data: nova, error } = await supabase
    .from('oportunidades')
    .insert({ ...dados, cliente_id: clienteId })
    .select('id')
    .single()
  if (error || !nova) return { erro: mensagem(error?.code) }
  void perfil
  atualizar(nova.id, clienteId)
  redirect(`/comercial/${nova.id}?salvo=novo`)
}

export async function mudarEtapaOportunidade(entrada: {
  id: string
  etapa: string
  motivo_perda?: string | null
}): Promise<EstadoComercial> {
  await obterUsuarioAtual()
  const d = etapaOportunidadeSchema.safeParse(entrada)
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Dados inválidos.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('oportunidades')
    .update({
      etapa: d.data.etapa,
      motivo_perda: d.data.etapa === 'perdida' ? (d.data.motivo_perda ?? null) : null,
    })
    .eq('id', d.data.id)
    .select('cliente_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501', error?.message) }
  atualizar(d.data.id, data.cliente_id)
  return { ok: true }
}

export async function definirProximoContato(
  id: string,
  data: string | null,
): Promise<EstadoComercial> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Oportunidade inválida.' }
  if (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Data inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase
    .from('oportunidades')
    .update({ proximo_contato: data })
    .eq('id', id)
  if (error) return { erro: mensagem(error.code) }
  atualizar(id)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Cotações
// ------------------------------------------------------------------------------------
export async function salvarCotacao(
  _: EstadoComercial,
  formData: FormData,
): Promise<EstadoComercial> {
  await obterUsuarioAtual()
  const d = cotacaoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  const { id, oportunidade_id, renovacao_id, ...dados } = d.data
  const { error } = id
    ? await supabase.from('cotacoes').update(dados).eq('id', id)
    : await supabase.from('cotacoes').insert({
        ...dados,
        oportunidade_id: oportunidade_id ?? null,
        renovacao_id: renovacao_id ?? null,
      })
  if (error) return { erro: mensagem(error.code) }
  // Registrar cotação leva a oportunidade para "Cotação" se ainda estiver antes disso.
  if (oportunidade_id && !id) {
    await supabase
      .from('oportunidades')
      .update({ etapa: 'cotacao' })
      .eq('id', oportunidade_id)
      .in('etapa', ['lead', 'qualificacao'])
  }
  if (oportunidade_id) atualizar(oportunidade_id)
  if (renovacao_id) revalidatePath(`/renovacoes/${renovacao_id}`)
  return { ok: true }
}

export async function mudarStatusCotacao(id: string, status: string): Promise<EstadoComercial> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Cotação inválida.' }
  if (!['solicitada', 'recebida', 'recusada', 'escolhida', 'descartada'].includes(status))
    return { erro: 'Situação inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('cotacoes')
    .update({ status })
    .eq('id', id)
    .select('oportunidade_id, renovacao_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  if (data.oportunidade_id) atualizar(data.oportunidade_id)
  if (data.renovacao_id) revalidatePath(`/renovacoes/${data.renovacao_id}`)
  return { ok: true }
}

export async function excluirCotacao(id: string): Promise<EstadoComercial> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Cotação inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('cotacoes')
    .delete()
    .eq('id', id)
    .select('oportunidade_id, renovacao_id')
    .maybeSingle()
  if (error || !data) return { erro: mensagem(error?.code ?? '42501') }
  if (data.oportunidade_id) atualizar(data.oportunidade_id)
  if (data.renovacao_id) revalidatePath(`/renovacoes/${data.renovacao_id}`)
  return { ok: true }
}

// ------------------------------------------------------------------------------------
// Venda cruzada
// ------------------------------------------------------------------------------------
export async function criarDaSugestao(entrada: {
  cliente_id: string
  ramo_id: string
  corretor_id: string | null
  regra: string
}): Promise<EstadoComercial & { id?: string }> {
  const perfil = await obterUsuarioAtual()
  const v = z
    .object({
      cliente_id: z.uuid(),
      ramo_id: z.uuid(),
      corretor_id: z.uuid().nullable(),
      regra: z.string().max(120),
    })
    .safeParse(entrada)
  if (!v.success) return { erro: 'Sugestão inválida.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('oportunidades')
    .insert({
      cliente_id: v.data.cliente_id,
      ramo_id: v.data.ramo_id,
      corretor_id: v.data.corretor_id ?? perfil.id,
      tipo: 'venda_cruzada',
      origem: 'carteira',
      titulo: v.data.regra,
    })
    .select('id')
    .single()
  if (error || !data) return { erro: mensagem(error?.code) }
  atualizar(data.id, v.data.cliente_id)
  return { ok: true, id: data.id }
}

export async function salvarRegra(entrada: unknown): Promise<EstadoComercial> {
  await obterUsuarioAtual()
  const d = regraSchema.safeParse(entrada)
  if (!d.success) return { erro: d.error.issues[0]?.message ?? 'Confira a regra.' }
  const supabase = await criarClienteServidor()
  const { id, ...dados } = d.data
  const { error } = id
    ? await supabase.from('regras_venda_cruzada').update(dados).eq('id', id)
    : await supabase.from('regras_venda_cruzada').insert(dados)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/comercial/carteira')
  return { ok: true }
}

export async function excluirRegra(id: string): Promise<EstadoComercial> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Regra inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('regras_venda_cruzada').delete().eq('id', id)
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/comercial/carteira')
  return { ok: true }
}

export async function rodarRotinaComercial(): Promise<EstadoComercial & { resumo?: string }> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') return { erro: 'Só o administrador pode rodar a rotina.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('rotina_comercial', {})
  if (error) return { erro: 'Não foi possível rodar a rotina.' }
  atualizar()
  return { ok: true, resumo: `${(data as { avisos?: number }).avisos ?? 0} aviso(s) enviado(s).` }
}
