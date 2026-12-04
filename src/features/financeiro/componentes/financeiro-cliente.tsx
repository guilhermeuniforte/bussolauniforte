'use client'

import { formatarMoeda } from '@/lib/formatadores'
import { TabelaComissoes, type LinhaComissao } from './tabela-comissoes'
import { TabelaParcelas, type LinhaParcela } from './tabela-parcelas'

/** Aba Financeiro da ficha do cliente: parcelas e comissões de todas as apólices dele. */
export function FinanceiroCliente({
  parcelas,
  comissoes,
}: {
  parcelas: LinhaParcela[]
  comissoes: LinhaComissao[]
}) {
  const atrasado = parcelas.filter((p) => p.status === 'atrasada').reduce((s, p) => s + p.valor, 0)
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-semibold">
          Parcelas (prêmio)
          {atrasado > 0 && (
            <span className="text-status-erro ml-2 text-sm font-normal">
              {formatarMoeda(atrasado)} em atraso
            </span>
          )}
        </h2>
        <TabelaParcelas linhas={parcelas} porPagina={10} nomeArquivo="parcelas-cliente" />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Comissões (receita da corretora)</h2>
        <TabelaComissoes linhas={comissoes} porPagina={10} nomeArquivo="comissoes-cliente" />
      </section>
    </div>
  )
}
