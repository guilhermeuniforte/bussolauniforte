import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { FiltrosFinanceiro } from '@/features/financeiro/componentes/filtros-financeiro'
import { TabelaParcelas } from '@/features/financeiro/componentes/tabela-parcelas'
import { mesDoFiltro, texto, type Params } from '@/features/financeiro/dados'
import { STATUS_PARCELA } from '@/features/financeiro/esquemas'
import { mesParaData } from '@/features/renovacoes/esquemas'

export const metadata: Metadata = { title: 'Parcelas' }

const STATUS_VALIDOS = ['abertas', ...Object.keys(STATUS_PARCELA)]

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const status = STATUS_VALIDOS.includes(texto(p.status) ?? '') ? texto(p.status)! : null
  // Vindo de "parcelas em atraso" (sem mês escolhido), mostra todos os meses.
  const mes = !p.mes && status ? null : mesDoFiltro(p.mes, true)
  const { supabase } = await contextoClientes()
  const { data } = await supabase.rpc('buscar_parcelas', {
    ...(status ? { p_status: status } : {}),
    ...(mes ? { p_mes: mesParaData(mes)! } : {}),
    p_limite: 1000,
  })
  return (
    <div className="space-y-4">
      <FiltrosFinanceiro
        mes={mes}
        permitirTodos
        filtros={[
          {
            chave: 'status',
            rotulo: 'Situação',
            opcoes: [
              { valor: 'abertas', rotulo: 'Em aberto (a vencer, atrasadas e sem informação)' },
              ...Object.entries(STATUS_PARCELA).map(([valor, rotulo]) => ({ valor, rotulo })),
            ],
          },
        ]}
      />
      <TabelaParcelas linhas={data ?? []} />
    </div>
  )
}

export default function PaginaParcelas({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  )
}
