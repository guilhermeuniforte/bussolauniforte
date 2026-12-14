import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { TabelaInadimplentes } from '@/features/financeiro/componentes/tabela-inadimplentes'
import { totaisInadimplentes } from '@/features/financeiro/inadimplentes'

export const metadata: Metadata = { title: 'Inadimplentes' }

async function Conteudo() {
  const { supabase } = await contextoClientes()
  const [{ data }, { count }] = await Promise.all([
    supabase.rpc('inadimplentes'),
    supabase
      .from('parcelas')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sem_informacao'),
  ])
  const linhas = data ?? []
  const t = totaisInadimplentes(linhas)
  return (
    <div className="space-y-6">
      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoIndicador
          destaque
          rotulo="Total em atraso"
          valor={<ValorReais valor={t.valor} />}
          detalhe={`${t.parcelas} parcela(s)`}
        />
        <CartaoIndicador
          rotulo="Clientes devendo"
          valor={t.clientes}
          detalhe={`${t.maisDe30} com mais de 30 dias`}
        />
        <CartaoIndicador
          rotulo="Maior atraso"
          valor={`${t.maiorAtraso} dias`}
          detalhe="Desde a parcela mais antiga"
        />
        <CartaoIndicador
          rotulo="Sem informação"
          valor={count ?? 0}
          detalhe="Parcelas importadas aguardando o relatório da Uniforte"
          href="/financeiro/parcelas?status=sem_informacao"
        />
      </section>
      <TabelaInadimplentes linhas={linhas} />
    </div>
  )
}

export default function PaginaInadimplentes() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
