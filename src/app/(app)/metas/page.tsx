import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { FiltroCorretor } from '@/features/comercial/componentes/filtro-corretor'
import { hojeSP } from '@/features/comercial/periodo'
import { PainelMetas } from '@/features/metas/componentes/painel-metas'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Metas' }

type Params = Promise<Record<string, string | string[] | undefined>>
const SITUACOES = [
  { valor: 'atuais', rotulo: 'Atuais' },
  { valor: 'encerradas', rotulo: 'Encerradas' },
  { valor: 'todas', rotulo: 'Todas' },
] as const
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const situacao = SITUACOES.find((s) => s.valor === p.situacao)?.valor ?? 'atuais'
  const { supabase, perfil, ehAdmin } = await contextoClientes()
  const [metas, usuarios] = await Promise.all([
    supabase.rpc('metas_com_progresso', {
      p_situacao: situacao,
      p_usuario: uuid(p.corretor) ?? undefined,
    }),
    listarCorretores(supabase),
  ])
  const href = (s: string) => {
    const q = new URLSearchParams()
    if (s !== 'atuais') q.set('situacao', s)
    if (typeof p.corretor === 'string') q.set('corretor', p.corretor)
    return `/metas${q.size ? `?${q}` : ''}`
  }
  return (
    <div className="space-y-6">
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
        <FiltroCorretor corretores={usuarios} />
      </div>
      <PainelMetas
        metas={metas.data ?? []}
        usuarios={usuarios}
        usuarioId={perfil.id}
        ehAdmin={ehAdmin}
        hoje={hojeSP()}
      />
    </div>
  )
}

export default function PaginaMetas({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Metas"
        descricao="Metas de cada um e da equipe, com o progresso calculado a partir do sistema."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
