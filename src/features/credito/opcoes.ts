import 'server-only'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import type { ProdutoOpcao } from './componentes/formulario-operacao'
import { listarProdutosFinanceiros } from './dados'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

/** Produtos ativos (de instituições ativas) e corretores para o formulário da operação. */
export async function opcoesOperacao(supabase: Cliente, incluirProduto?: string | null) {
  const [produtos, corretores] = await Promise.all([
    listarProdutosFinanceiros(supabase),
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
  ])
  const lista: ProdutoOpcao[] = produtos
    // Produtos Financeiros (Módulo 42): só consórcios.
    .filter(
      (p) =>
        (p.modalidade === 'consorcio' && p.ativo && p.instituicoes_financeiras?.ativa) ||
        p.id === incluirProduto,
    )
    .map((p) => ({
      id: p.id,
      nome: p.nome,
      instituicao: p.instituicoes_financeiras?.nome ?? '',
      modalidade: p.modalidade,
      base_comissao: p.base_comissao,
      percentual_comissao: p.percentual_comissao,
      meses_comissao: p.meses_comissao,
      recebimento: p.recebimento,
    }))
    .sort((a, b) => a.instituicao.localeCompare(b.instituicao) || a.nome.localeCompare(b.nome))
  return { produtos: lista, corretores: corretores.data ?? [] }
}
