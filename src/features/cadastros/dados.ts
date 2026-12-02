import 'server-only'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

/** Cliente da sessão (RLS vale) + se o usuário pode editar os cadastros (só admin). */
export async function contextoCadastros() {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  return { supabase, podeEditar: perfil.papel === 'admin' }
}

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export async function opcoesSeguradoras(supabase: Cliente) {
  const { data } = await supabase
    .from('seguradoras')
    .select('id, nome')
    .eq('ativa', true)
    .order('nome')
  return data ?? []
}

export async function opcoesRamos(supabase: Cliente) {
  const { data } = await supabase.from('ramos').select('id, nome').eq('ativo', true).order('nome')
  return data ?? []
}
