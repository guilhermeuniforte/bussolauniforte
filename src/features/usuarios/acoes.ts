'use server'

import { revalidatePath } from 'next/cache'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { origemDaRequisicao } from '@/lib/origem'
import { exigirAdmin } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { montarLinkConfirmacao } from '@/features/auth/rotas'
import { conviteSchema, idUsuarioSchema, type EstadoLink } from './esquemas'

// Bloqueio no Supabase Auth para usuário desativado (~100 anos). "none" desbloqueia.
const BLOQUEIO_PERMANENTE = '876000h'

type AcaoAdmin = 'convite' | 'ativacao' | 'desativacao' | 'link_redefinicao'

/** Registra na auditoria uma ação feita pelo admin (gravação com a chave secreta). */
async function auditar(adminId: string, acao: AcaoAdmin, alvoId: string) {
  await criarClienteServico().from('auditoria').insert({
    usuario_id: adminId,
    acao,
    tabela: 'perfis',
    registro_id: alvoId,
    origem: 'web',
  })
}

export async function convidarUsuario(_: EstadoLink, formData: FormData): Promise<EstadoLink> {
  const admin = await exigirAdmin()
  const dados = conviteSchema.safeParse(Object.fromEntries(formData))
  if (!dados.success) return { campos: errosPorCampo(dados.error) }

  const { data, error } = await criarClienteServico().auth.admin.generateLink({
    type: 'invite',
    email: dados.data.email,
    options: { data: { nome: dados.data.nome } },
  })

  if (error || !data.user || !data.properties?.hashed_token) {
    if (error?.code === 'email_exists' || error?.status === 422) {
      return { campos: { email: 'Este e-mail já tem acesso. Use "Gerar link de senha" na lista.' } }
    }
    return { erro: 'Não foi possível gerar o convite. Tente de novo.' }
  }

  await auditar(admin.id, 'convite', data.user.id)
  revalidatePath('/admin/usuarios')
  return {
    link: montarLinkConfirmacao(await origemDaRequisicao(), data.properties.hashed_token, 'invite'),
    para: dados.data.nome,
  }
}

export async function gerarLinkRedefinicao(usuarioId: string): Promise<EstadoLink> {
  const admin = await exigirAdmin()
  const id = idUsuarioSchema.safeParse(usuarioId)
  if (!id.success) return { erro: 'Usuário inválido.' }

  const supabase = await criarClienteServidor()
  const { data: alvo } = await supabase
    .from('perfis')
    .select('email, nome, ativo')
    .eq('id', id.data)
    .maybeSingle()
  if (!alvo) return { erro: 'Usuário não encontrado.' }
  if (!alvo.ativo) return { erro: 'Reative o usuário antes de gerar um link de senha.' }

  const { data, error } = await criarClienteServico().auth.admin.generateLink({
    type: 'recovery',
    email: alvo.email,
  })
  if (error || !data.properties?.hashed_token) {
    return { erro: 'Não foi possível gerar o link. Tente de novo.' }
  }

  await auditar(admin.id, 'link_redefinicao', id.data)
  return {
    link: montarLinkConfirmacao(
      await origemDaRequisicao(),
      data.properties.hashed_token,
      'recovery',
    ),
    para: alvo.nome,
  }
}

export async function alterarSituacao(
  usuarioId: string,
  ativo: boolean,
): Promise<{ erro?: string }> {
  const admin = await exigirAdmin()
  const id = idUsuarioSchema.safeParse(usuarioId)
  if (!id.success) return { erro: 'Usuário inválido.' }
  if (id.data === admin.id) return { erro: 'Você não pode desativar a si mesmo.' }

  const servico = criarClienteServico()

  // Ao reativar, libera o login antes; ao desativar, bloqueia depois de marcar o perfil.
  if (ativo) {
    const { error } = await servico.auth.admin.updateUserById(id.data, { ban_duration: 'none' })
    if (error) return { erro: 'Não foi possível liberar o acesso. Tente de novo.' }
  }

  // Pela sessão do admin: o RLS e os triggers de proteção valem, e a auditoria registra.
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('perfis').update({ ativo }).eq('id', id.data)
  if (error) return { erro: error.message }

  if (!ativo) {
    const { error: erroBloqueio } = await servico.auth.admin.updateUserById(id.data, {
      ban_duration: BLOQUEIO_PERMANENTE,
    })
    // O perfil já está inativo (o RLS bloqueia tudo); o bloqueio no Auth impede novos logins.
    if (erroBloqueio)
      return { erro: 'Usuário desativado, mas o bloqueio de login falhou. Tente de novo.' }
  }

  await auditar(admin.id, ativo ? 'ativacao' : 'desativacao', id.data)
  revalidatePath('/admin/usuarios')
  return {}
}

export type Vinculos = {
  apolices: number
  comissoes: number
  consorcios: number
  oportunidades: number
  tarefas: number
  sinistros: number
  clientes: number
}

/** O que está ligado ao usuário (para decidir se a exclusão precisa de transferência). */
export async function consultarVinculos(
  usuarioId: string,
): Promise<{ vinculos?: Vinculos; erro?: string }> {
  await exigirAdmin()
  const id = idUsuarioSchema.safeParse(usuarioId)
  if (!id.success) return { erro: 'Usuário inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('vinculos_usuario', { p_id: id.data })
  if (error) return { erro: 'Não foi possível consultar o histórico do usuário.' }
  return { vinculos: data as Vinculos }
}

/**
 * Exclui o usuário (login, perfil e o que é só dele). Com histórico, transfere tudo para
 * `destinoId` na mesma transação. Pela sessão do admin: a função confere permissão e regras.
 */
export async function excluirUsuario(
  usuarioId: string,
  destinoId: string | null,
): Promise<{ erro?: string; transferidoPara?: string | null }> {
  const admin = await exigirAdmin()
  const id = idUsuarioSchema.safeParse(usuarioId)
  const destino = destinoId ? idUsuarioSchema.safeParse(destinoId) : null
  if (!id.success || (destino && !destino.success)) return { erro: 'Usuário inválido.' }
  if (id.data === admin.id) return { erro: 'Você não pode excluir a si mesmo.' }

  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('excluir_usuario', {
    p_id: id.data,
    p_destino: destino?.success ? destino.data : undefined,
  })
  if (error) {
    return {
      erro: ['42501', '23514', 'P0002'].includes(error.code ?? '')
        ? error.message
        : 'Não foi possível excluir o usuário. Tente de novo.',
    }
  }
  revalidatePath('/admin/usuarios')
  return {
    transferidoPara: (data as { transferido_para: string | null } | null)?.transferido_para ?? null,
  }
}
