'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { pessoaAniversarioSchema } from './esquemas'

export type EstadoPessoa = { ok?: boolean; erro?: string; campos?: Record<string, string> }

const atualizar = () => {
  revalidatePath('/clientes/aniversariantes')
  revalidatePath('/')
}

/** Inclui ou altera uma pessoa da lista de aniversários. */
export async function salvarPessoaAniversario(
  id: string | null,
  _: EstadoPessoa,
  formData: FormData,
): Promise<EstadoPessoa> {
  await obterUsuarioAtual()
  const d = pessoaAniversarioSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const dados = { ...d.data, data_nascimento: d.data.data_nascimento as string }
  const supabase = await criarClienteServidor()
  const tabela = supabase.from('pessoas_aniversario')
  const { error } = id ? await tabela.update(dados).eq('id', id) : await tabela.insert(dados)
  if (error) return { erro: error.code === '42501' ? 'Sem permissão.' : 'Não foi possível salvar.' }
  atualizar()
  return { ok: true }
}

/** Remove uma pessoa da lista de aniversários. */
export async function excluirPessoaAniversario(id: string): Promise<EstadoPessoa> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Pessoa inválida.' }
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase
    .from('pessoas_aniversario')
    .delete({ count: 'exact' })
    .eq('id', id)
  if (error || !count) return { erro: 'Não foi possível remover.' }
  atualizar()
  return { ok: true }
}
