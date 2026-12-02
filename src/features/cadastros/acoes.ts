'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { mensagemErroBanco, produtoSchema, SCHEMAS, type EntidadeCadastro } from './esquemas'

export type EstadoCadastro = {
  ok?: boolean
  erro?: string
  campos?: Record<string, string>
  id?: string
}

const ENTIDADES = Object.keys(SCHEMAS) as EntidadeCadastro[]

async function exigirAdminNaAcao() {
  const perfil = await obterUsuarioAtual()
  return perfil.papel === 'admin'
}

/**
 * Cria (id vazio) ou altera um cadastro. Usa a sessão do usuário: o RLS garante que só o
 * admin grava, e a auditoria registra quem fez. Uso no formulário:
 * `useActionState(salvarCadastro.bind(null, 'ramos', id), {})`.
 */
export async function salvarCadastro(
  entidade: EntidadeCadastro,
  id: string | null,
  _: EstadoCadastro,
  formData: FormData,
): Promise<EstadoCadastro> {
  if (!ENTIDADES.includes(entidade)) return { erro: 'Cadastro inválido.' }
  if (!(await exigirAdminNaAcao())) return { erro: mensagemErroBanco('42501', entidade) }

  const entrada: Record<string, unknown> = Object.fromEntries(formData)
  if (entidade === 'produtos') entrada.ramos = formData.getAll('ramos')
  const dados = SCHEMAS[entidade].safeParse(entrada)
  if (!dados.success) return { campos: errosPorCampo(dados.error) }

  const supabase = await criarClienteServidor()

  // Produto e seus ramos são gravados juntos, numa função do banco (tudo ou nada).
  if (entidade === 'produtos') {
    const p = dados.data as z.infer<typeof produtoSchema>
    const { data, error } = await supabase.rpc('salvar_produto', {
      p_id: id,
      p_seguradora_id: p.seguradora_id,
      p_nome: p.nome,
      p_ativo: p.ativo,
      p_observacoes: p.observacoes,
      p_ramos: p.ramos,
    })
    if (error) return { erro: mensagemErroBanco(error.code, entidade) }
    revalidatePath('/cadastros', 'layout')
    return { ok: true, id: data }
  }

  const tabela = supabase.from(entidade)
  const resultado = id
    ? await tabela
        .update(dados.data as never)
        .eq('id', id)
        .select('id')
        .single()
    : await tabela
        .insert(dados.data as never)
        .select('id')
        .single()

  if (resultado.error) return { erro: mensagemErroBanco(resultado.error.code, entidade) }

  revalidatePath('/cadastros', 'layout')
  return { ok: true, id: (resultado.data as { id: string }).id }
}

export async function excluirCadastro(
  entidade: EntidadeCadastro,
  id: string,
): Promise<EstadoCadastro> {
  if (!ENTIDADES.includes(entidade) || !z.uuid().safeParse(id).success)
    return { erro: 'Cadastro inválido.' }
  if (!(await exigirAdminNaAcao())) return { erro: mensagemErroBanco('42501', entidade) }

  const supabase = await criarClienteServidor()
  const { error } = await supabase.from(entidade).delete().eq('id', id)
  if (error) return { erro: mensagemErroBanco(error.code, entidade) }

  revalidatePath('/cadastros', 'layout')
  return { ok: true }
}

export type RegraAplicavel = {
  percentualComissao: number | null
  percentualParceiro: number | null
  percentualCorretores: number | null
  regraComissaoId: string | null
  regraParceiroId: string | null
}

/** Regra de comissão que vale para seguradora + ramo (+ produto, se houver) — a mesma função que o Módulo 6 vai usar. */
export async function consultarRegra(
  seguradoraId: string,
  ramoId: string,
  produtoId?: string | null,
): Promise<RegraAplicavel | { erro: string }> {
  if (!z.uuid().safeParse(seguradoraId).success || !z.uuid().safeParse(ramoId).success) {
    return { erro: 'Escolha a seguradora e o ramo.' }
  }
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .rpc('regra_comissao_aplicavel', {
      p_seguradora_id: seguradoraId,
      p_ramo_id: ramoId,
      ...(produtoId && z.uuid().safeParse(produtoId).success ? { p_produto_id: produtoId } : {}),
    })
    .single()
  if (error || !data) return { erro: 'Não foi possível consultar a regra.' }
  return {
    percentualComissao: data.percentual_comissao,
    percentualParceiro: data.percentual_parceiro,
    percentualCorretores: data.percentual_corretores,
    regraComissaoId: data.regra_comissao_id,
    regraParceiroId: data.regra_parceiro_id,
  }
}
