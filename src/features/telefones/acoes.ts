'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { telefoneUtilSchema } from './esquemas'

export type EstadoTelefone = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function mensagem(codigo: string | undefined, daSeguradora: boolean) {
  if (codigo === '23505') return 'Esse número já está cadastrado aqui.'
  if (codigo === '42501')
    return daSeguradora
      ? 'Só o administrador altera os telefones das seguradoras.'
      : 'Você não tem permissão para alterar este telefone.'
  return 'Não foi possível salvar. Tente de novo.'
}

function revalidar() {
  revalidatePath('/cadastros', 'layout')
  revalidatePath('/configuracoes/telefones')
}

/**
 * Cria (id vazio) ou altera um telefone útil. Usa a sessão do usuário: o RLS decide quem grava
 * (seguradora: admin; Uniforte: qualquer usuário ativo) e a auditoria registra quem fez.
 */
export async function salvarTelefone(
  id: string | null,
  _: EstadoTelefone,
  formData: FormData,
): Promise<EstadoTelefone> {
  const perfil = await obterUsuarioAtual()
  const dados = telefoneUtilSchema.safeParse(Object.fromEntries(formData))
  if (!dados.success) return { campos: errosPorCampo(dados.error) }
  const daSeguradora = !!dados.data.seguradora_id
  if (daSeguradora && perfil.papel !== 'admin') return { erro: mensagem('42501', true) }

  const supabase = await criarClienteServidor()
  const tabela = supabase.from('telefones_uteis')
  const { error } = id
    ? await tabela.update(dados.data).eq('id', id).select('id').single()
    : await tabela.insert(dados.data).select('id').single()
  if (error) return { erro: mensagem(error.code, daSeguradora) }
  revalidar()
  return { ok: true }
}

export async function excluirTelefone(id: string): Promise<EstadoTelefone> {
  if (!z.uuid().safeParse(id).success) return { erro: 'Telefone inválido.' }
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('telefones_uteis')
    .delete()
    .eq('id', id)
    .select('id, seguradora_id')
  if (error) return { erro: mensagem(error.code, false) }
  if (!data?.length) return { erro: 'Você não tem permissão para excluir este telefone.' }
  revalidar()
  return { ok: true }
}
