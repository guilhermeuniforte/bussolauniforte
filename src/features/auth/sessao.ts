import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import type { Perfil } from '@/lib/supabase/database.types'

/**
 * Usuário logado e o seu perfil, uma vez por requisição.
 * Sem sessão → /entrar. Usuário desativado → encerra a sessão e volta ao login com aviso.
 */
export const obterUsuarioAtual = cache(async (): Promise<Perfil> => {
  const supabase = await criarClienteServidor()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/entrar')

  const { data: perfil } = await supabase
    .from('perfis')
    .select('*')
    .eq('id', data.user.id)
    .maybeSingle()

  if (!perfil || !perfil.ativo) {
    await supabase.auth.signOut()
    redirect('/entrar?aviso=desativado')
  }
  return perfil
})

/** Mesmo que obterUsuarioAtual, mas só deixa passar o admin. */
export async function exigirAdmin(): Promise<Perfil> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') redirect('/?aviso=sem-permissao')
  return perfil
}
