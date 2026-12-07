import { Suspense } from 'react'
import { redirect } from 'next/navigation'

type Params = Promise<Record<string, string | string[] | undefined>>

async function Redirecionar({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const tarefa = typeof p.tarefa === 'string' ? p.tarefa : null
  redirect(
    tarefa ? `/agenda/tarefas?visao=todas&tarefa=${encodeURIComponent(tarefa)}` : '/agenda/tarefas',
  )
  return null
}

/** Endereço curto usado nos avisos. */
export default function PaginaTarefasAtalho({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense>
      <Redirecionar searchParams={searchParams} />
    </Suspense>
  )
}
