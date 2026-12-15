import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { ConteudoOperacoes, type Params } from '@/features/credito/componentes/conteudo-operacoes'
import { NavegacaoCredito } from '@/features/credito/componentes/navegacao-credito'

export const metadata: Metadata = { title: 'Crédito e consórcio' }

export default function PaginaCredito({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Crédito e consórcio"
        descricao="Crédito com garantia de imóvel ou veículo e financiamentos. Os consórcios ficam na aba Consórcios."
        acoes={
          <Button asChild>
            <Link href="/credito/nova">
              <Plus aria-hidden /> Nova operação
            </Link>
          </Button>
        }
      />
      <NavegacaoCredito />
      <Suspense fallback={<CarregandoLista />}>
        <ConteudoOperacoes searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
