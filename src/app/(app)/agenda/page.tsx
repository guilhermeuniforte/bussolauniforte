import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { NavegacaoAgenda } from '@/features/agenda/componentes/navegacao-agenda'
import { SemanaAgenda } from '@/features/agenda/componentes/semana'
import { compromissosDoPeriodo } from '@/features/agenda/dados'
import { diasDaSemana, hojeIso, somarDias } from '@/features/agenda/esquemas'

export const metadata: Metadata = { title: 'Agenda' }

type Params = Promise<Record<string, string | string[] | undefined>>

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const hoje = hojeIso()
  const base =
    typeof p.semana === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.semana) ? p.semana : hoje
  const dias = diasDaSemana(base)
  const inicio = `${dias[0]}T00:00:00-03:00`
  const fim = `${somarDias(dias[6], 1)}T00:00:00-03:00`
  const { supabase, perfil } = await contextoClientes()
  const [{ compromissos, ocupado }, pessoas, tarefas] = await Promise.all([
    compromissosDoPeriodo(supabase, inicio, fim),
    listarCorretores(supabase),
    supabase
      .from('tarefas')
      .select('id, titulo, prazo, hora, responsavel_id, status')
      .in('status', ['aberta', 'em_andamento'])
      .gte('prazo', dias[0])
      .lte('prazo', dias[6]),
  ])
  return (
    <SemanaAgenda
      dias={dias}
      hoje={hoje}
      compromissos={compromissos}
      ocupado={ocupado}
      tarefas={tarefas.data ?? []}
      pessoas={pessoas}
      usuarioId={perfil.id}
    />
  )
}

export default function PaginaAgenda({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Agenda e tarefas"
        descricao="Compromissos de todos. Os particulares aparecem só para o dono; os outros veem “Ocupado”."
      />
      <NavegacaoAgenda />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
