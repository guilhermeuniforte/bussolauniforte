import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { AgendaPeriodo, type TarefaDoDia } from '@/features/agenda/componentes/agenda-periodo'
import { compromissosDoPeriodo, listarTarefas } from '@/features/agenda/dados'
import {
  diasDaVisao,
  hojeIso,
  lerVisao,
  somarDias,
  unificarCompromissos,
} from '@/features/agenda/esquemas'

export const metadata: Metadata = { title: 'Agenda' }

type Params = Promise<Record<string, string | string[] | undefined>>

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const hoje = hojeIso()
  const { visao, data } = lerVisao(p, hoje)
  const dias = diasDaVisao(visao, data)
  const ultimo = dias[dias.length - 1]
  const inicio = `${dias[0]}T00:00:00-03:00`
  const fim = `${somarDias(ultimo, 1)}T00:00:00-03:00`
  const { supabase, perfil, ehAdmin } = await contextoClientes()
  const [{ compromissos, ocupado }, pessoas, doPeriodo, abertas] = await Promise.all([
    compromissosDoPeriodo(supabase, inicio, fim),
    listarCorretores(supabase),
    // Tarefas com prazo no período (as concluídas aparecem riscadas).
    listarTarefas(supabase, { prazoDe: dias[0], prazoAte: ultimo, concluidasDesde: dias[0] }),
    // Abertas de qualquer data: as atrasadas e as sem data ficam acima do calendário.
    listarTarefas(supabase, { concluidasDesde: null }),
  ])
  const comPessoas = (t: (typeof abertas)[number]): TarefaDoDia => ({
    ...t,
    pessoas: [t.responsavel_id, ...(t.tarefa_participantes ?? []).map((x) => x.usuario_id)],
  })
  const tarefas = doPeriodo.map(comPessoas)
  const pendentes = abertas
    .filter((t) => !t.prazo || (t.prazo < hoje && (t.prazo < dias[0] || t.prazo > ultimo)))
    .map(comPessoas)
  const idAberta = typeof p.tarefa === 'string' ? p.tarefa : null
  let tarefaAberta = idAberta
    ? ([...tarefas, ...pendentes].find((t) => t.id === idAberta) ?? null)
    : null
  if (idAberta && !tarefaAberta) {
    const [t] = await listarTarefas(supabase, { id: idAberta })
    tarefaAberta = t ? comPessoas(t) : null
  }
  return (
    <AgendaPeriodo
      visao={visao}
      data={data}
      dias={dias}
      hoje={hoje}
      compromissos={unificarCompromissos(compromissos, perfil.id)}
      ocupado={ocupado}
      tarefas={tarefas}
      pendentes={pendentes}
      pessoas={pessoas}
      usuarioId={perfil.id}
      ehAdmin={ehAdmin}
      tarefaAberta={tarefaAberta}
    />
  )
}

export default function PaginaAgenda({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Agenda"
        descricao="Compromissos e tarefas de todos, no mesmo calendário. A tarefa aparece no dia do prazo, com a caixinha para concluir. O mesmo compromisso em várias agendas aparece uma vez; os particulares aparecem para todos, com a marca de particular."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
