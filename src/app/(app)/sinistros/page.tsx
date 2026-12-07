import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { FiltroCorretor } from '@/features/comercial/componentes/filtro-corretor'
import { ListaSinistros } from '@/features/sinistros/componentes/lista-sinistros'
import { NavegacaoSinistros } from '@/features/sinistros/componentes/navegacao-sinistros'
import { buscarSinistros } from '@/features/sinistros/dados'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Sinistros' }

type Params = Promise<Record<string, string | string[] | undefined>>
const SITUACOES = [
  { valor: 'abertos', rotulo: 'Em andamento' },
  { valor: 'concluidos', rotulo: 'Concluídos' },
  { valor: 'todos', rotulo: 'Todos' },
] as const
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const situacao = SITUACOES.find((s) => s.valor === p.situacao)?.valor ?? 'abertos'
  const { supabase } = await contextoClientes()
  const ano = new Date().getFullYear()
  const [linhas, ind, corretores] = await Promise.all([
    buscarSinistros(supabase, {
      etapa: situacao === 'todos' ? null : situacao,
      responsavel: uuid(p.corretor),
    }),
    supabase.rpc('indicadores_sinistros', { p_ano: ano }),
    listarCorretores(supabase),
  ])
  const d = ind.data
  const href = (s: string) => {
    const q = new URLSearchParams()
    if (s !== 'abertos') q.set('situacao', s)
    if (typeof p.corretor === 'string') q.set('corretor', p.corretor)
    return `/sinistros${q.size ? `?${q}` : ''}`
  }
  return (
    <div className="space-y-6">
      {d && (
        <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CartaoIndicador
            destaque
            rotulo="Em andamento"
            valor={d.abertos}
            detalhe={d.parados ? `${d.parados} parado(s) há 7 dias ou mais` : 'Nenhum parado'}
          />
          <CartaoIndicador
            rotulo="Documentos pendentes"
            valor={d.docs_pendentes}
            detalhe="Obrigatórios, nos sinistros abertos"
          />
          <CartaoIndicador
            rotulo={`Indenizado em ${ano}`}
            valor={<ValorReais valor={Number(d.valor_indenizado_ano)} />}
            detalhe={`${d.indenizados_ano} sinistro(s)${d.dias_medio ? ` · ${String(d.dias_medio).replace('.', ',')} dias em média` : ''}`}
          />
          <CartaoIndicador
            rotulo={`Ocorridos em ${ano}`}
            valor={d.abertos_ano}
            detalhe={`${d.negados_ano} negado(s)`}
          />
        </section>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Situação" className="flex flex-wrap gap-2">
          {SITUACOES.map((s) => (
            <Link
              key={s.valor}
              href={href(s.valor)}
              aria-current={situacao === s.valor ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-10 items-center rounded-full border px-4 text-sm',
                situacao === s.valor
                  ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                  : 'border-border bg-card hover:bg-muted',
              )}
            >
              {s.rotulo}
            </Link>
          ))}
        </nav>
        <FiltroCorretor corretores={corretores} />
      </div>
      <ListaSinistros linhas={linhas} />
    </div>
  )
}

export default function PaginaSinistros({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Sinistros"
        descricao="Acompanhe cada sinistro do aviso à indenização, com o checklist de documentos."
        acoes={
          <Button asChild>
            <Link href="/sinistros/novo">
              <Plus aria-hidden /> Registrar sinistro
            </Link>
          </Button>
        }
      />
      <NavegacaoSinistros />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
