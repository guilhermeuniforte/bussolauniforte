import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaClientes } from '@/features/clientes/componentes/lista-clientes'
import { TransferirCarteira } from '@/features/clientes/componentes/transferir-carteira'
import {
  buscarClientes,
  contextoClientes,
  listarCorretores,
  listarEquipe,
  POR_PAGINA,
} from '@/features/clientes/dados'

export const metadata: Metadata = { title: 'Clientes' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

async function Acoes() {
  const { supabase, ehAdmin } = await contextoClientes()
  const corretores = ehAdmin ? await listarCorretores(supabase) : []
  return (
    <div className="flex flex-wrap gap-2">
      {ehAdmin && <TransferirCarteira corretores={corretores} />}
      <Button asChild>
        <Link href="/clientes/novo">
          <Plus aria-hidden /> Novo cliente
        </Link>
      </Button>
    </div>
  )
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase } = await contextoClientes()
  const [resultado, corretores, equipe] = await Promise.all([
    buscarClientes(supabase, {
      busca: texto(p.busca),
      status: texto(p.status),
      responsavel: texto(p.responsavel),
      corretor: texto(p.corretor),
      origem: texto(p.origem),
      pagina: Number(texto(p.pagina) ?? 1) || 1,
    }),
    listarCorretores(supabase),
    listarEquipe(supabase),
  ])
  return (
    <ListaClientes
      linhas={resultado.linhas}
      total={resultado.total}
      pagina={resultado.pagina}
      porPagina={POR_PAGINA}
      corretores={corretores}
      equipe={equipe}
    />
  )
}

export default function PaginaClientes({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Clientes"
        descricao="Pessoas e empresas, com contatos, bens, vínculos e histórico."
        acoes={
          <Suspense>
            <Acoes />
          </Suspense>
        }
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
