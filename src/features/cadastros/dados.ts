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

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR')

/** Produtos com o nome da seguradora e a lista de ramos de cada um. */
export async function listarProdutos(supabase: Cliente) {
  const { data } = await supabase
    .from('produtos')
    .select('*, seguradoras(nome), produto_ramos(ramos(id, nome))')
  return (data ?? [])
    .map(({ seguradoras: s, produto_ramos, ...p }) => ({
      ...p,
      seguradora: s?.nome ?? '',
      ramos: produto_ramos
        .map((pr) => pr.ramos)
        .filter((r): r is { id: string; nome: string } => !!r)
        .sort(porNome),
    }))
    .sort((a, b) => a.seguradora.localeCompare(b.seguradora, 'pt-BR') || porNome(a, b))
}
