'use server'

import { revalidatePath } from 'next/cache'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import type { DadosCnpj } from '@/integrations/dados-publicos/brasilapi'
import { consultarCnpjCompleto } from '@/integrations/dados-publicos/cnpj-servidor'
import { cnpjValido, soAlfanumerico } from '@/lib/br/validacoes'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export type ResultadoConsulta =
  | { erro: string }
  | {
      cnpj: string
      dados: DadosCnpj
      cliente: { id: string; nome: string; status: string } | null
    }

/** Consulta de CNPJ do Início (Módulo 44): dados públicos e se já é cliente. */
export async function consultarCnpjInicio(entrada: string): Promise<ResultadoConsulta> {
  await obterUsuarioAtual()
  const cnpj = soAlfanumerico(entrada)
  if (!cnpjValido(cnpj)) return { erro: 'CNPJ inválido. Confira os números.' }
  const [dados, supabase] = await Promise.all([consultarCnpjCompleto(cnpj), criarClienteServidor()])
  if (!dados)
    return {
      erro: 'Não achei esse CNPJ, ou a consulta está fora do ar. Tente de novo em instantes.',
    }
  const { data: cliente } = await supabase
    .from('clientes')
    .select('id, nome, status')
    .eq('documento', cnpj)
    .maybeSingle()
  return { cnpj, dados, cliente: cliente ?? null }
}

/** Cadastra o prospect com os dados da consulta e abre a oportunidade em Prospecções. */
export async function adicionarComoProspeccao(
  entrada: string,
): Promise<{ erro: string } | { clienteId: string; oportunidadeId: string | null }> {
  const perfil = await obterUsuarioAtual()
  const r = await consultarCnpjInicio(entrada)
  if ('erro' in r) return r
  if (r.cliente) return { erro: `Esse CNPJ já está cadastrado como ${r.cliente.nome}.` }
  const d = r.dados
  const supabase = await criarClienteServidor()
  const vazio = (t: string | undefined | null) => (t && t.trim() ? t.trim() : null)
  const { data: novo, error } = await supabase
    .from('clientes')
    .insert({
      tipo: 'pj',
      nome: d.razaoSocial.slice(0, 200),
      nome_fantasia: vazio(d.nomeFantasia)?.slice(0, 200) ?? null,
      documento: r.cnpj,
      cnae: vazio(d.cnae)?.slice(0, 200) ?? null,
      inscricao_estadual: vazio(d.inscricaoEstadual)?.slice(0, 30) ?? null,
      email: vazio(d.email),
      telefone: vazio(d.telefone),
      cep: d.cep && d.cep.length === 8 ? d.cep : null,
      logradouro: vazio(d.logradouro),
      numero: vazio(d.numero),
      complemento: vazio(d.complemento),
      bairro: vazio(d.bairro),
      cidade: vazio(d.cidade),
      uf: /^[A-Z]{2}$/.test(d.uf) ? d.uf : null,
      cnpj_consultado_em: new Date().toISOString(),
      status: 'prospect',
      origem: 'prospeccao',
      corretor_responsavel_id: perfil.id,
    })
    .select('id')
    .single()
  if (error || !novo) return { erro: 'Não foi possível cadastrar o prospect.' }
  const { data: op } = await supabase
    .from('oportunidades')
    .insert({
      cliente_id: novo.id,
      corretor_id: perfil.id,
      tipo: 'seguro_novo',
      titulo: `Prospecção – ${(d.nomeFantasia || d.razaoSocial).slice(0, 140)}`,
      origem: 'prospeccao',
    })
    .select('id')
    .single()
  revalidatePath('/comercial')
  revalidatePath('/clientes')
  return { clienteId: novo.id, oportunidadeId: op?.id ?? null }
}
