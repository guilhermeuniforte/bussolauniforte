import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaApolices } from '@/features/apolices/componentes/lista-apolices'
import { buscarApolices, carregarOpcoes, POR_PAGINA_APOLICES } from '@/features/apolices/dados'
import { contextoClientes } from '@/features/clientes/dados'

export const metadata: Metadata = { title: 'Apólices' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase } = await contextoClientes()
  const [{ linhas, total, pagina }, opcoes] = await Promise.all([
    buscarApolices(supabase, {
      busca: texto(p.busca),
      situacao: texto(p.situacao),
      seguradora: texto(p.seguradora),
      ramo: texto(p.ramo),
      corretor: texto(p.corretor),
      vencimento: texto(p.vencimento),
      pagina: Number(texto(p.pagina) ?? 1) || 1,
    }),
    carregarOpcoes(supabase),
  ])
  return (
    <ListaApolices
      linhas={linhas}
      total={total}
      pagina={pagina}
      porPagina={POR_PAGINA_APOLICES}
      seguradoras={opcoes.seguradoras}
      ramos={opcoes.ramos}
      corretores={opcoes.corretores}
    />
  )
}

export default function PaginaApolices({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Apólices"
        descricao="Apólices, endossos e averbações de todos os clientes."
        acoes={
          <Button asChild>
            <Link href="/apolices/nova">
              <Plus aria-hidden /> Nova apólice
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
