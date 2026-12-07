import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Tv } from 'lucide-react'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { PERIODOS, intervaloPeriodo } from '@/features/comercial/periodo'
import { FiltrosRelatorio } from '@/features/relatorios/componentes/filtros-relatorio'
import { TabelaRelatorio } from '@/features/relatorios/componentes/tabela-relatorio'
import { AGRUPAMENTOS, BASES, type Agrupamento, type Base } from '@/features/relatorios/opcoes'
import { formatarData } from '@/lib/formatadores'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Relatórios' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)
const texto = (v: unknown) => (typeof v === 'string' ? v : '')

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const base: Base = texto(p.base) in BASES ? (texto(p.base) as Base) : 'producao'
  const agrupar: Agrupamento =
    texto(p.agrupar) in AGRUPAMENTOS ? (texto(p.agrupar) as Agrupamento) : 'mes'
  const periodo = PERIODOS.find((x) => x.valor === p.periodo)?.valor ?? 'mes'
  const { inicio, fim } = intervaloPeriodo(periodo)
  const corretor = uuid(p.corretor)
  const { supabase } = await contextoClientes()
  const [r, corretores] = await Promise.all([
    supabase.rpc('relatorio', {
      p_base: base,
      p_inicio: inicio,
      p_fim: fim,
      p_agrupar: agrupar,
      p_corretor: corretor ?? undefined,
    }),
    listarCorretores(supabase),
  ])
  const href = (b: string) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(p)) if (typeof v === 'string' && k !== 'base') q.set(k, v)
    if (b !== 'producao') q.set('base', b)
    return `/relatorios${q.size ? `?${q}` : ''}`
  }
  return (
    <div className="space-y-4">
      <nav aria-label="Relatório" className="flex flex-wrap gap-2">
        {Object.entries(BASES).map(([k, b]) => (
          <Link
            key={k}
            href={href(k)}
            aria-current={base === k ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full border px-4 text-sm',
              base === k
                ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {b.rotulo}
          </Link>
        ))}
      </nav>
      <FiltrosRelatorio corretores={corretores} />
      <p className="text-muted-foreground text-sm">
        {base === 'carteira'
          ? `Vigentes em ${formatarData(fim)}`
          : `De ${formatarData(inicio)} a ${formatarData(fim)}`}
        {corretor && ' · valores na parte do corretor (divisão da apólice)'}
      </p>
      {r.error ? (
        <Alert tom="erro">Não foi possível montar o relatório. Tente de novo.</Alert>
      ) : (
        <TabelaRelatorio
          base={base}
          agrupar={agrupar}
          linhas={r.data ?? []}
          nomeArquivo={`bussola-${base}-${agrupar}-${inicio}-a-${fim}.csv`}
        />
      )}
    </div>
  )
}

export default function PaginaRelatorios({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Relatórios"
        descricao="Produção, carteira e comissões por mês, ramo, seguradora ou corretor."
        acoes={
          <Button asChild variant="contorno">
            <Link href="/tv" target="_blank">
              <Tv aria-hidden /> Modo TV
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
