import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { NavegacaoAgenda } from '@/features/agenda/componentes/navegacao-agenda'
import { AgendaPeriodo } from '@/features/agenda/componentes/agenda-periodo'
import { compromissosDoPeriodo } from '@/features/agenda/dados'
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
  const { supabase, perfil } = await contextoClientes()
  const [{ compromissos, ocupado }, pessoas, tarefas] = await Promise.all([
    compromissosDoPeriodo(supabase, inicio, fim),
    listarCorretores(supabase),
    supabase
      .from('tarefas')
      .select('id, titulo, prazo, hora, responsavel_id, status, tarefa_participantes(usuario_id)')
      .in('status', ['aberta', 'em_andamento'])
      .gte('prazo', dias[0])
      .lte('prazo', ultimo),
  ])
  return (
    <AgendaPeriodo
      visao={visao}
      data={data}
      dias={dias}
      hoje={hoje}
      compromissos={unificarCompromissos(compromissos, perfil.id)}
      ocupado={ocupado}
      tarefas={(tarefas.data ?? []).map((t) => ({
        ...t,
        pessoas: [
          t.responsavel_id,
          ...(t.tarefa_participantes ?? []).map((x: { usuario_id: string }) => x.usuario_id),
        ],
      }))}
      pessoas={pessoas}
      usuarioId={perfil.id}
    />
  )
}

export default function PaginaAgenda({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Agenda"
        descricao="Compromissos e tarefas de todos. O mesmo compromisso em várias agendas aparece uma vez, com todas as pessoas. Os particulares aparecem só para o dono."
      />
      <NavegacaoAgenda />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
