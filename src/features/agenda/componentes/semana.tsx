'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  ChevronLeft,
  ChevronRight,
  ListTodo,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Users,
  Video,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  TIPOS_COMPROMISSO,
  diasOcupados,
  partesSP,
  somarDias,
  type TipoCompromisso,
} from '../esquemas'

export type ItemAgenda = {
  id: string
  titulo: string
  tipo: string
  privado: boolean
  inicio: string
  fim: string
  dia_inteiro: boolean
  local: string | null
  link: string | null
  cancelado: boolean
  dono_id: string
  dono: { id: string; nome: string } | null
  clientes: { id: string; nome: string } | null
  compromisso_participantes: { usuario_id: string }[]
}
export type BlocoOcupado = {
  chave: string
  dono_id: string
  dono: string
  inicio: string
  fim: string
  dia_inteiro: boolean
}
export type TarefaDoDia = {
  id: string
  titulo: string
  prazo: string | null
  hora: string | null
  responsavel_id: string
  status: string
}

const NOMES_DIA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const COR_TIPO: Record<TipoCompromisso, string> = {
  reuniao: 'border-l-[var(--menu-ativo)]',
  visita: 'border-l-status-ok',
  ligacao: 'border-l-azul-violeta',
  evento: 'border-l-status-atencao',
  pessoal: 'border-l-muted-foreground',
}
const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-10 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

function horario(i: { inicio: string; fim: string; dia_inteiro: boolean }, dia: string) {
  if (i.dia_inteiro) return 'Dia todo'
  const a = partesSP(i.inicio)
  const b = partesSP(i.fim)
  const ini = a.dia === dia ? a.hora : '…'
  const fim = b.dia === dia ? b.hora : '…'
  return `${ini}–${fim}`
}

const tituloSemana = (dias: string[]) => {
  const f = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  return `${f(dias[0])} a ${f(dias[6])}/${dias[6].slice(0, 4)}`
}

export function SemanaAgenda({
  dias,
  hoje,
  compromissos,
  ocupado,
  tarefas,
  pessoas,
  usuarioId,
}: {
  dias: string[]
  hoje: string
  compromissos: ItemAgenda[]
  ocupado: BlocoOcupado[]
  tarefas: TarefaDoDia[]
  pessoas: { id: string; nome: string }[]
  usuarioId: string
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [carregando, iniciar] = useTransition()
  const pessoa = params.get('pessoa') ?? 'todos'

  function ir(m: Record<string, string | null>) {
    const novo = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(m)) {
      if (v) novo.set(k, v)
      else novo.delete(k)
    }
    iniciar(() => router.replace(`${caminho}${novo.size ? `?${novo}` : ''}`, { scroll: false }))
  }

  const daPessoa = (dono: string, participantes: string[] = []) =>
    pessoa === 'todos' || dono === pessoa || participantes.includes(pessoa)
  const visiveis = compromissos.filter((c) =>
    daPessoa(
      c.dono_id,
      c.compromisso_participantes.map((p) => p.usuario_id),
    ),
  )
  const blocos = ocupado.filter((o) => daPessoa(o.dono_id))
  const tarefasVisiveis = tarefas.filter((t) => pessoa === 'todos' || t.responsavel_id === pessoa)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="border-border flex items-center rounded-full border">
          <Button
            variant="fantasma"
            size="sm"
            aria-label="Semana anterior"
            onClick={() => ir({ semana: somarDias(dias[0], -7) })}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <span className="min-w-44 text-center text-sm font-medium" aria-live="polite">
            {tituloSemana(dias)}
          </span>
          <Button
            variant="fantasma"
            size="sm"
            aria-label="Próxima semana"
            onClick={() => ir({ semana: somarDias(dias[0], 7) })}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        {!dias.includes(hoje) && (
          <Button variant="fantasma" size="sm" onClick={() => ir({ semana: null })}>
            Hoje
          </Button>
        )}
        <select
          aria-label="De quem"
          className={classeSelect}
          value={pessoa}
          onChange={(e) => ir({ pessoa: e.target.value === 'todos' ? null : e.target.value })}
        >
          <option value="todos">Agenda de todos</option>
          <option value={usuarioId}>Só a minha</option>
          {pessoas
            .filter((p) => p.id !== usuarioId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
        </select>
        {carregando && (
          <Loader2 className="text-muted-foreground size-4 animate-spin" aria-hidden />
        )}
        <Button asChild size="sm" className="ml-auto">
          <Link href="/agenda/novo">
            <Plus aria-hidden /> Novo compromisso
          </Link>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {dias.map((dia, i) => {
          const doDia = visiveis
            .filter((c) => diasOcupados(c.inicio, c.fim).includes(dia))
            .sort(
              (a, b) =>
                Number(b.dia_inteiro) - Number(a.dia_inteiro) || a.inicio.localeCompare(b.inicio),
            )
          const ocupadoDia = blocos.filter((o) => diasOcupados(o.inicio, o.fim).includes(dia))
          const tarefasDia = tarefasVisiveis.filter((t) => t.prazo === dia)
          const ehHoje = dia === hoje
          return (
            <section
              key={dia}
              aria-label={`${NOMES_DIA[i]} ${dia.slice(8, 10)}/${dia.slice(5, 7)}`}
              className={cn(
                'bg-muted/50 rounded-cartao flex min-h-40 flex-col gap-2 p-2',
                ehHoje && 'ring-azul-violeta ring-2',
              )}
            >
              <header className="flex items-baseline justify-between px-1">
                <span className="text-muted-foreground text-xs font-medium uppercase">
                  {NOMES_DIA[i]}
                </span>
                <span
                  className={cn(
                    'text-lg font-semibold tabular-nums',
                    ehHoje && 'text-azul-violeta',
                  )}
                >
                  {dia.slice(8, 10)}
                </span>
              </header>
              <ul className="flex flex-col gap-1.5">
                {doDia.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/agenda/${c.id}`}
                      className={cn(
                        'bg-card border-border hover:bg-muted block rounded-lg border border-l-4 px-2 py-1.5 text-xs focus-visible:ring-2 focus-visible:outline-none',
                        COR_TIPO[c.tipo as TipoCompromisso] ?? '',
                        c.cancelado && 'line-through opacity-60',
                      )}
                    >
                      <span className="text-muted-foreground block tabular-nums">
                        {horario(c, dia)}
                      </span>
                      <span className="flex items-center gap-1 font-medium">
                        {c.privado && <Lock className="size-3 shrink-0" aria-label="Particular" />}
                        <span className="line-clamp-2">{c.titulo}</span>
                      </span>
                      <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5">
                        {pessoa === 'todos' && c.dono && <span>{c.dono.nome.split(' ')[0]}</span>}
                        {c.compromisso_participantes.length > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <Users className="size-3" aria-hidden />+
                            {c.compromisso_participantes.length}
                          </span>
                        )}
                        {c.link && <Video className="size-3" aria-label="Online" />}
                        {c.local && <MapPin className="size-3" aria-label={c.local} />}
                        {c.clientes && <span className="truncate">{c.clientes.nome}</span>}
                        {!c.privado &&
                          TIPOS_COMPROMISSO[c.tipo as TipoCompromisso] &&
                          c.tipo !== 'reuniao' && (
                            <span>{TIPOS_COMPROMISSO[c.tipo as TipoCompromisso]}</span>
                          )}
                      </span>
                    </Link>
                  </li>
                ))}
                {ocupadoDia.map((o) => (
                  <li
                    key={o.chave}
                    className="border-border text-muted-foreground rounded-lg border border-dashed px-2 py-1.5 text-xs"
                    title="Compromisso particular"
                  >
                    <span className="block tabular-nums">{horario(o, dia)}</span>
                    <span className="font-medium">Ocupado · {o.dono.split(' ')[0]}</span>
                  </li>
                ))}
              </ul>
              {tarefasDia.length > 0 && (
                <Link
                  href="/agenda/tarefas"
                  className="text-muted-foreground hover:text-foreground mt-auto flex items-center gap-1 px-1 text-xs"
                >
                  <ListTodo className="size-3.5" aria-hidden /> {tarefasDia.length} tarefa(s) com
                  prazo
                </Link>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
