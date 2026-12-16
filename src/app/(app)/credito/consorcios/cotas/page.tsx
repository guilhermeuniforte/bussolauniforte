import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { ConteudoOperacoes, type Params } from '@/features/credito/componentes/conteudo-operacoes'
import { NavegacaoCredito } from '@/features/credito/componentes/navegacao-credito'

export const metadata: Metadata = { title: 'Cotas · Consórcios' }

export default function PaginaCotas({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Consórcios"
        descricao="Cotas de consórcio de todos os clientes."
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
        <ConteudoOperacoes searchParams={searchParams} consorcio />
      </Suspense>
    </div>
  )
}
