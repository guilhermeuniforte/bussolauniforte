import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaApolices } from '@/features/apolices/componentes/lista-apolices'
import { ListaEndossos, type LinhaEndosso } from '@/features/apolices/componentes/lista-endossos'
import { buscarApolices, carregarOpcoes, POR_PAGINA_APOLICES } from '@/features/apolices/dados'
import { contextoClientes } from '@/features/clientes/dados'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Apólices' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

const ABAS = [
  { valor: 'apolices', rotulo: 'Apólices' },
  { valor: 'endossos', rotulo: 'Endossos' },
] as const

function Abas({ aba }: { aba: string }) {
  return (
    <nav aria-label="Apólices ou endossos" className="flex flex-wrap gap-2">
      {ABAS.map((a) => (
        <Link
          key={a.valor}
          href={a.valor === 'apolices' ? '/apolices' : '/apolices?aba=endossos'}
          aria-current={aba === a.valor ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium',
            aba === a.valor
              ? 'border-transparent bg-[var(--menu-ativo)] text-white'
              : 'border-border bg-card hover:bg-muted',
          )}
        >
          {a.rotulo}
        </Link>
      ))}
    </nav>
  )
}

/** Endossos de todas as apólices, em ordem alfabética do cliente. */
async function Endossos() {
  const { supabase } = await contextoClientes()
  const { data } = await supabase
    .from('endossos')
    .select(
      'id, numero_endosso, tipo, status, data_emissao, inicio_efeito, premio_endosso, apolices!inner(id, numero_apolice, clientes(nome), seguradoras(nome), ramos(nome))',
    )
    .limit(2000)
  const linhas: LinhaEndosso[] = (data ?? [])
    .map((e) => ({
      id: e.id,
      numero_endosso: e.numero_endosso,
      tipo: e.tipo,
      status: e.status,
      data_emissao: e.data_emissao,
      inicio_efeito: e.inicio_efeito,
      premio_endosso: e.premio_endosso,
      apolice_id: e.apolices.id,
      numero_apolice: e.apolices.numero_apolice,
      cliente: e.apolices.clientes?.nome ?? '—',
      seguradora: e.apolices.seguradoras?.nome ?? '—',
      ramo: e.apolices.ramos?.nome ?? '—',
    }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, 'pt-BR'))
  return <ListaEndossos linhas={linhas} />
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const aba = p.aba === 'endossos' ? 'endossos' : 'apolices'
  if (aba === 'endossos')
    return (
      <div className="space-y-4">
        <Abas aba={aba} />
        <Endossos />
      </div>
    )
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
    <div className="space-y-4">
      <Abas aba={aba} />
      <ListaApolices
        linhas={linhas}
        total={total}
        pagina={pagina}
        porPagina={POR_PAGINA_APOLICES}
        seguradoras={opcoes.seguradoras}
        ramos={opcoes.ramos}
        corretores={opcoes.corretores}
      />
    </div>
  )
}

export default function PaginaApolices({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Apólices"
        descricao="Apólices e endossos de todos os clientes, em ordem alfabética."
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
