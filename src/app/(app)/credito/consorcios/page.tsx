import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { PainelConsorcios } from '@/features/credito/componentes/painel-consorcios'
import { NavegacaoCredito } from '@/features/credito/componentes/navegacao-credito'
import { FiltrosFinanceiro } from '@/features/financeiro/componentes/filtros-financeiro'
import { mesDoFiltro, type Params } from '@/features/financeiro/dados'
import { mesParaData } from '@/features/renovacoes/esquemas'

export const metadata: Metadata = { title: 'Painel · Consórcios' }

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const mes = mesDoFiltro(p.mes)
  const { supabase } = await contextoClientes()
  const [{ data: cotas }, { data: painel }] = await Promise.all([
    supabase.rpc('consorcios_contemplacao', { p_limite: 10 }),
    supabase.rpc('painel_consorcios', { p_mes: mesParaData(mes)! }),
  ])
  return (
    <div className="space-y-6">
      <FiltrosFinanceiro mes={mes} />
      <PainelConsorcios cotas={cotas ?? []} painel={(painel ?? {}) as Record<string, number>} />
    </div>
  )
}

/** Painel dos consórcios (Módulo 42): cotas mais perto da contemplação e os números do mês. */
export default function PaginaPainelConsorcios({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Consórcios"
        descricao="Cotas mais perto da contemplação e os números do mês."
        acoes={
          <Button asChild>
            <Link href="/credito/nova">
              <Plus aria-hidden /> Novo consórcio
            </Link>
          </Button>
        }
      />
      <NavegacaoCredito />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
