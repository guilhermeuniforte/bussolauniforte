import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { NavegacaoAgenda } from '@/features/agenda/componentes/navegacao-agenda'
import { ListaTarefas } from '@/features/agenda/componentes/tarefas'
import { listarTarefas } from '@/features/agenda/dados'
import { hojeIso, somarDias } from '@/features/agenda/esquemas'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Tarefas' }

type Params = Promise<Record<string, string | string[] | undefined>>
const VISOES = [
  { valor: 'minhas', rotulo: 'Minhas' },
  { valor: 'atribuidas', rotulo: 'Que eu pedi' },
  { valor: 'todas', rotulo: 'Todas' },
] as const

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const visao = VISOES.find((v) => v.valor === p.visao)?.valor ?? 'minhas'
  const { supabase, perfil, ehAdmin } = await contextoClientes()
  const hoje = hojeIso()
  const [tarefas, corretores] = await Promise.all([
    listarTarefas(supabase, {
      responsavel: visao === 'minhas' ? perfil.id : null,
      criadoPor: visao === 'atribuidas' ? perfil.id : null,
      concluidasDesde: somarDias(hoje, -7),
    }),
    listarCorretores(supabase),
  ])
  const lista =
    visao === 'atribuidas' ? tarefas.filter((t) => t.responsavel_id !== perfil.id) : tarefas
  return (
    <div className="space-y-4">
      <nav aria-label="Quais tarefas" className="flex flex-wrap gap-2">
        {VISOES.map((v) => (
          <Link
            key={v.valor}
            href={v.valor === 'minhas' ? '/agenda/tarefas' : `/agenda/tarefas?visao=${v.valor}`}
            aria-current={visao === v.valor ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full border px-4 text-sm',
              visao === v.valor
                ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {v.rotulo}
          </Link>
        ))}
      </nav>
      <ListaTarefas
        tarefas={lista}
        corretores={corretores}
        usuarioId={perfil.id}
        hoje={hoje}
        mostrarResponsavel={visao !== 'minhas'}
        ehAdmin={ehAdmin}
      />
      <p className="text-muted-foreground text-xs">
        Concluídas aparecem por 7 dias. Todo dia às 06:10 cada um recebe o resumo do dia.
      </p>
    </div>
  )
}

export default function PaginaTarefas({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Agenda e tarefas"
        descricao="Tarefas de todos: crie para você ou para um colega."
      />
      <NavegacaoAgenda />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
