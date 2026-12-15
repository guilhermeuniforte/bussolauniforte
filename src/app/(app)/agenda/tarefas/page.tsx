import { Suspense } from 'react'
import { redirect } from 'next/navigation'

type Params = Promise<Record<string, string | string[] | undefined>>

async function Redirecionar({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const tarefa = typeof p.tarefa === 'string' ? p.tarefa : null
  redirect(tarefa ? `/agenda?tarefa=${encodeURIComponent(tarefa)}` : '/agenda')
  return null
}

/** Endereço antigo: tarefas e compromissos ficam na mesma tela da Agenda (Módulo 36). */
export default function PaginaTarefas({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense>
      <Redirecionar searchParams={searchParams} />
    </Suspense>
  )
}
