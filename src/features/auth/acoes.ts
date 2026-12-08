'use server'

import { redirect } from 'next/navigation'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import {
  definirSenhaSchema,
  entrarSchema,
  errosPorCampo,
  mensagemErroLogin,
  type EstadoFormulario,
} from './esquemas'
import { destinoSeguro } from './rotas'

export async function entrar(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const dados = entrarSchema.safeParse(Object.fromEntries(formData))
  if (!dados.success) return { campos: errosPorCampo(dados.error) }

  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.auth.signInWithPassword({
    email: dados.data.email,
    password: dados.data.senha,
  })
  if (error || !data.user) return { erro: mensagemErroLogin(error?.code) }

  // Perfil desativado (mesmo que o bloqueio no Auth ainda não tenha valido): não entra.
  const { data: perfil } = await supabase
    .from('perfis')
    .select('ativo')
    .eq('id', data.user.id)
    .maybeSingle()
  if (!perfil?.ativo) {
    await supabase.auth.signOut()
    return { erro: mensagemErroLogin('user_banned') }
  }

  await supabase.rpc('registrar_acesso', { acao: 'login' })
  redirect(destinoSeguro(dados.data.proxima))
}

export async function sair() {
  const supabase = await criarClienteServidor()
  await supabase.rpc('registrar_acesso', { acao: 'logout' })
  await supabase.auth.signOut()
  redirect('/entrar')
}

export async function definirSenha(
  _: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const dados = definirSenhaSchema.safeParse(Object.fromEntries(formData))
  if (!dados.success) return { campos: errosPorCampo(dados.error) }

  const supabase = await criarClienteServidor()
  const { data: usuario } = await supabase.auth.getUser()
  if (!usuario.user) {
    return { erro: 'O link expirou. Peça ao administrador um novo link.' }
  }

  const { error } = await supabase.auth.updateUser({ password: dados.data.senha })
  if (error) {
    if (error.code === 'same_password') {
      return { campos: { senha: 'Escolha uma senha diferente da anterior.' } }
    }
    if (error.code === 'weak_password') {
      return { campos: { senha: 'Senha fraca. Use letras, números e pelo menos 10 caracteres.' } }
    }
    return { erro: 'Não foi possível salvar a senha. Tente de novo.' }
  }

  await supabase.rpc('registrar_acesso', { acao: 'login' })
  redirect('/')
}

/**
 * Valida o link de convite ou de redefinição de senha. Só roda quando a pessoa clica no botão
 * (POST): pré-visualizações de WhatsApp, Outlook e Teams abrem o link (GET) e, se a validação
 * fosse na abertura, gastariam o token de uso único antes da pessoa.
 */
export async function confirmarLink(formData: FormData) {
  const tokenHash = String(formData.get('token_hash') ?? '')
  const tipo = String(formData.get('type') ?? '')
  if (/^[A-Za-z0-9_-]{10,200}$/.test(tokenHash) && (tipo === 'invite' || tipo === 'recovery')) {
    const supabase = await criarClienteServidor()
    const { error } = await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })
    if (!error) redirect('/definir-senha')
  }
  redirect('/entrar?aviso=link-invalido')
}
