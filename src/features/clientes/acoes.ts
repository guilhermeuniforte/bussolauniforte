'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import {
  anotacaoSchema,
  bemSchema,
  clienteRapidoSchema,
  clienteSchema,
  contatoClienteSchema,
  enderecoSchema,
  extrasReceitaSchema,
  lerCorretoresDoForm,
  vinculoSchema,
} from './esquemas'
import { mascaraCep, mascaraTelefone } from '@/lib/br/mascaras'

export type EstadoForm = {
  ok?: boolean
  erro?: string
  campos?: Record<string, string>
  id?: string
  /** Documento já cadastrado: para mostrar "abrir ficha". */
  duplicado?: { clienteId: string | null; nome: string | null; responsavel: string | null }
}

function mensagem(codigo: string | undefined): string {
  if (codigo === '23505') return 'Já existe um cadastro igual.'
  if (codigo === '42501') return 'Você não tem permissão para esta alteração.'
  if (codigo === '23503') return 'Este cadastro está em uso.'
  if (codigo === '23514') return 'Algum campo está fora do formato esperado.'
  return 'Não foi possível salvar. Tente de novo.'
}

const atualizarFicha = (id?: string | null) => {
  revalidatePath('/clientes')
  if (id) revalidatePath(`/clientes/${id}`)
}

// ------------------------------------------------------------------------------------
// Duplicidade
// ------------------------------------------------------------------------------------
export async function verificarDocumento(documento: string) {
  await obterUsuarioAtual()
  const limpo = documento.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (limpo.length !== 11 && limpo.length !== 14) return null
  const supabase = await criarClienteServidor()
  const { data } = await supabase.rpc('cliente_por_documento', { p_documento: limpo }).maybeSingle()
  if (!data) return null
  return { clienteId: data.cliente_id, nome: data.nome, responsavel: data.responsavel }
}

// ------------------------------------------------------------------------------------
// Cliente
// ------------------------------------------------------------------------------------
export async function salvarCliente(
  id: string | null,
  _: EstadoForm,
  formData: FormData,
): Promise<EstadoForm> {
  const perfil = await obterUsuarioAtual()
  const dados = clienteSchema.safeParse(Object.fromEntries(formData))
  if (!dados.success) return { campos: errosPorCampo(dados.error) }
  const extras = lerExtrasReceita(formData)
  const corretoresMarcados = lerCorretoresDoForm(formData)

  const registro: Record<string, unknown> = { ...dados.data }
  if (registro.documento) {
    const existente = await verificarDocumento(registro.documento as string)
    if (existente && existente.clienteId !== id) {
      return {
        campos: { documento: 'Documento já cadastrado.' },
        duplicado: existente,
      }
    }
  }

  const supabase = await criarClienteServidor()
  if (id) {
    // Só o admin troca o responsável (transferência de carteira).
    if (perfil.papel !== 'admin') delete registro.corretor_responsavel_id
    const { error } = await supabase
      .from('clientes')
      .update(registro as never)
      .eq('id', id)
    if (error) return { erro: mensagem(error.code) }
    await gravarCorretores(supabase, id, corretoresMarcados)
    const socios = await gravarExtrasReceita(supabase, id, extras)
    atualizarFicha(id)
    redirect(`/clientes/${id}?salvo=1${socios ? `&socios=${socios}` : ''}`)
  }

  if (!registro.corretor_responsavel_id) registro.corretor_responsavel_id = perfil.id
  const { data, error } = await supabase
    .from('clientes')
    .insert(registro as never)
    .select('id')
    .single()
  if (error) return { erro: mensagem(error.code) }
  await gravarCorretores(supabase, data.id, corretoresMarcados)
  const socios = await gravarExtrasReceita(supabase, data.id, extras)
  atualizarFicha(data.id)
  // Redireciona pelo servidor: o formulário de "novo cliente" não guarda o resultado anterior
  // (com cacheComponents o Next mantém o estado das telas visitadas).
  redirect(`/clientes/${data.id}?salvo=novo${socios ? `&socios=${socios}` : ''}`)
}

function lerExtrasReceita(formData: FormData) {
  try {
    const bruto = formData.get('receita')
    if (typeof bruto !== 'string' || !bruto) return null
    const r = extrasReceitaSchema.safeParse(JSON.parse(bruto))
    if (!r.success) return null
    // Sócios só entram se a caixa "cadastrar os sócios como vínculos" estiver marcada.
    if (formData.get('importar_socios') !== 'on') r.data.socios = []
    return r.data
  } catch {
    return null
  }
}

type Supa = Awaited<ReturnType<typeof criarClienteServidor>>

/** Grava a lista de corretores do cliente (quando o formulário trouxe a lista). */
async function gravarCorretores(supabase: Supa, clienteId: string, ids: string[] | null) {
  if (ids === null) return
  await supabase.rpc('salvar_corretores_cliente', { p_cliente_id: clienteId, p_corretores: ids })
}

/**
 * Grava o que veio da Receita: endereço (se o cliente ainda não tiver um igual), e-mail/telefone
 * como contato "Geral" e os sócios como vínculos. Devolve quantos vínculos novos foram criados.
 * Falhas aqui não impedem o cadastro do cliente.
 */
async function gravarExtrasReceita(
  supabase: Supa,
  clienteId: string,
  extras: ReturnType<typeof lerExtrasReceita>,
) {
  if (!extras) return 0
  const e = extras.endereco
  if (e && (e.logradouro || e.cidade || e.cep)) {
    const cep = e.cep ? mascaraCep(e.cep) : null
    const { data: existentes } = await supabase
      .from('enderecos_cliente')
      .select('cep, numero, principal')
      .eq('cliente_id', clienteId)
    const repetido = existentes?.some((x) => x.cep === cep && (x.numero ?? '') === (e.numero ?? ''))
    if (!repetido) {
      await supabase.from('enderecos_cliente').insert({
        cliente_id: clienteId,
        tipo: 'principal',
        cep,
        logradouro: e.logradouro || null,
        numero: e.numero || null,
        complemento: e.complemento || null,
        bairro: e.bairro || null,
        cidade: e.cidade || null,
        uf: e.uf ? e.uf.toUpperCase().slice(0, 2) : null,
        principal: !existentes?.some((x) => x.principal),
        observacoes: 'Endereço da Receita Federal.',
      })
    }
  }
  const k = extras.contato
  if (k && (k.email || k.telefone)) {
    const telefone = k.telefone ? mascaraTelefone(k.telefone) : null
    const { data: existentes } = await supabase
      .from('contatos_cliente')
      .select('email, telefone, principal')
      .eq('cliente_id', clienteId)
    const repetido = existentes?.some(
      (x) => (k.email && x.email === k.email) || (telefone && x.telefone === telefone),
    )
    if (!repetido) {
      await supabase.from('contatos_cliente').insert({
        cliente_id: clienteId,
        nome: 'Geral',
        email: k.email || null,
        telefone,
        principal: !existentes?.some((x) => x.principal),
        observacoes: 'Contato da Receita Federal.',
      })
    }
  }
  if (extras.socios?.length) {
    const { data } = await supabase.rpc('importar_socios_receita', {
      p_cliente_id: clienteId,
      p_socios: extras.socios,
    })
    return data ?? 0
  }
  return 0
}

export async function excluirCliente(id: string): Promise<EstadoForm> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin')
    return { erro: 'Só o administrador exclui clientes. Inative em vez disso.' }
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase.from('clientes').delete({ count: 'exact' }).eq('id', id)
  if (error || !count) return { erro: mensagem(error?.code ?? '42501') }
  revalidatePath('/clientes')
  return { ok: true }
}

export async function transferirCarteira(
  para: string,
  de: string | null,
  clientes: string[] | null,
) {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') return { erro: 'Só o administrador transfere a carteira.' }
  if (!z.uuid().safeParse(para).success) return { erro: 'Escolha o corretor que vai receber.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('transferir_carteira', {
    p_para: para,
    ...(de ? { p_de: de } : {}),
    ...(clientes?.length ? { p_clientes: clientes } : {}),
  })
  if (error) return { erro: mensagem(error.code) }
  revalidatePath('/clientes', 'layout')
  return { ok: true, quantidade: data }
}

// ------------------------------------------------------------------------------------
// Itens da ficha (contatos, bens, vínculos, anotações)
// ------------------------------------------------------------------------------------
const ITENS = {
  contatos_cliente: contatoClienteSchema,
  enderecos_cliente: enderecoSchema,
  bens: bemSchema,
  vinculos_cliente: vinculoSchema,
  anotacoes: anotacaoSchema,
} as const
export type ItemFicha = keyof typeof ITENS

export async function salvarItem(
  item: ItemFicha,
  clienteId: string,
  id: string | null,
  _: EstadoForm,
  formData: FormData,
): Promise<EstadoForm> {
  if (!(item in ITENS)) return { erro: 'Item inválido.' }
  await obterUsuarioAtual()
  const entrada: Record<string, unknown> = {
    ...Object.fromEntries(formData),
    cliente_id: clienteId,
  }
  // Campos que se repetem (vários telefones/e-mails do contato).
  if (item === 'contatos_cliente') {
    entrada.telefones = formData.getAll('telefones')
    entrada.emails = formData.getAll('emails')
  }
  const dados = ITENS[item].safeParse(entrada)
  if (!dados.success) return { campos: errosPorCampo(dados.error) }

  const supabase = await criarClienteServidor()
  const tabela = supabase.from(item)
  const { error } = id
    ? await tabela.update(dados.data as never).eq('id', id)
    : await tabela.insert(dados.data as never)
  if (error) {
    if (item === 'vinculos_cliente' && error.code === '23505')
      return { erro: 'Esse vínculo já existe.' }
    return { erro: mensagem(error.code) }
  }
  atualizarFicha(clienteId)
  revalidatePath('/clientes', 'layout')
  return { ok: true }
}

export async function excluirItem(
  item: ItemFicha,
  clienteId: string,
  id: string,
): Promise<EstadoForm> {
  if (!(item in ITENS)) return { erro: 'Item inválido.' }
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase.from(item).delete({ count: 'exact' }).eq('id', id)
  if (error || !count) return { erro: mensagem(error?.code ?? '42501') }
  atualizarFicha(clienteId)
  revalidatePath('/clientes', 'layout')
  return { ok: true }
}

/** Cria uma pessoa ou empresa mínima (ex.: o pai de um sócio) para usar num vínculo. */
export async function criarClienteRapido(dados: {
  tipo: string
  nome: string
  documento?: string
}) {
  const perfil = await obterUsuarioAtual()
  const v = clienteRapidoSchema.safeParse(dados)
  if (!v.success) return { erro: v.error.issues[0]?.message ?? 'Dados inválidos.' }
  if (v.data.documento) {
    const existente = await verificarDocumento(v.data.documento)
    if (existente?.clienteId)
      return { id: existente.clienteId, nome: existente.nome ?? v.data.nome, existente: true }
  }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('clientes')
    .insert({ ...v.data, status: 'prospect', corretor_responsavel_id: perfil.id })
    .select('id, nome')
    .single()
  if (error) return { erro: mensagem(error.code) }
  return { id: data.id, nome: data.nome }
}

/** Busca rápida (escolher cliente num vínculo e na busca global). */
export async function buscarClientesRapido(termo: string) {
  await obterUsuarioAtual()
  if (termo.trim().length < 2) return []
  const supabase = await criarClienteServidor()
  const { data } = await supabase.rpc('buscar_clientes', { p_termo: termo, p_limite: 8 })
  return (data ?? []).map((c) => ({
    id: c.id,
    nome: c.nome,
    tipo: c.tipo,
    documento: c.documento,
    cidade: c.cidade,
    uf: c.uf,
  }))
}
