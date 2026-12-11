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
  NOMES_MES,
  TIPOS_COMPROMISSO,
  VISOES_AGENDA,
  diasOcupados,
  hojeIso,
  navegarVisao,
  partesSP,
  tituloVisao,
  trocarMesAno,
  type TipoCompromisso,
  type VisaoAgenda,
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
  /** Donos e participantes de todas as cópias (compromissos iguais unificados, Módulo 29B). */
  pessoas: string[]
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
  /** Responsável e as outras pessoas da tarefa. */
  pessoas: string[]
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

/** Nome do dia da semana (Seg…Dom) de uma data aaaa-mm-dd. */
const nomeDia = (dia: string) => NOMES_DIA[(new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7]

function CartaoCompromisso({
  c,
  dia,
  mostrarDono,
  compacto,
  grande,
  nomes,
}: {
  c: ItemAgenda
  dia: string
  mostrarDono: boolean
  compacto?: boolean
  grande?: boolean
  nomes?: Map<string, string>
}) {
  const nomesPessoas = c.pessoas
    .map((id) => nomes?.get(id) ?? (id === c.dono_id ? c.dono?.nome : undefined))
    .filter((n): n is string => !!n)
    .map((n) => n.split(' ')[0])
    .join(', ')
  return (
    <Link
      href={`/agenda/${c.id}`}
      className={cn(
        'bg-card border-border hover:bg-muted block rounded-lg border border-l-4 text-xs focus-visible:ring-2 focus-visible:outline-none',
        compacto ? 'px-1.5 py-1' : grande ? 'px-3 py-2 sm:text-sm' : 'px-2 py-1.5',
        COR_TIPO[c.tipo as TipoCompromisso] ?? '',
        c.cancelado && 'line-through opacity-60',
      )}
    >
      {compacto ? (
        <span className="flex items-center gap-1">
          <span className="text-muted-foreground shrink-0 tabular-nums">
            {c.dia_inteiro ? '•' : partesSP(c.inicio).dia === dia ? partesSP(c.inicio).hora : '…'}
          </span>
          {c.privado && <Lock className="size-3 shrink-0" aria-label="Particular" />}
          <span className="truncate font-medium">{c.titulo}</span>
        </span>
      ) : (
        <>
          <span className="text-muted-foreground block tabular-nums">{horario(c, dia)}</span>
          <span className="flex items-center gap-1 font-medium">
            {c.privado && <Lock className="size-3 shrink-0" aria-label="Particular" />}
            <span className="line-clamp-2">{c.titulo}</span>
          </span>
          <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5">
            {mostrarDono && nomesPessoas && (
              <span className="inline-flex items-center gap-0.5">
                {c.pessoas.length > 1 && <Users className="size-3" aria-hidden />}
                {nomesPessoas}
              </span>
            )}
            {!mostrarDono && c.pessoas.length > 1 && (
              <span className="inline-flex items-center gap-0.5">
                <Users className="size-3" aria-hidden />+{c.pessoas.length - 1}
              </span>
            )}
            {c.link && <Video className="size-3" aria-label="Online" />}
            {c.local && <MapPin className="size-3" aria-label={c.local} />}
            {c.clientes && <span className="truncate">{c.clientes.nome}</span>}
            {!c.privado && TIPOS_COMPROMISSO[c.tipo as TipoCompromisso] && c.tipo !== 'reuniao' && (
              <span>{TIPOS_COMPROMISSO[c.tipo as TipoCompromisso]}</span>
            )}
          </span>
        </>
      )}
    </Link>
  )
}

/** Agenda nas visões dia, semana e mês (D141). */
export function AgendaPeriodo({
  visao,
  data,
  dias,
  hoje,
  compromissos,
  ocupado,
  tarefas,
  pessoas,
  usuarioId,
}: {
  visao: VisaoAgenda
  data: string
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
  const ano = Number(data.slice(0, 4))
  const mes = Number(data.slice(5, 7))
  const anoAtual = Number(hojeIso().slice(0, 4))
  const anos = Array.from(
    new Set([...Array.from({ length: 7 }, (_, i) => anoAtual - 3 + i), ano]),
  ).sort()

  function ir(m: Record<string, string | null>) {
    const novo = new URLSearchParams(params.toString())
    novo.delete('semana') // endereço antigo
    for (const [k, v] of Object.entries(m)) {
      if (v) novo.set(k, v)
      else novo.delete(k)
    }
    iniciar(() => router.replace(`${caminho}${novo.size ? `?${novo}` : ''}`, { scroll: false }))
  }
  const irData = (d: string) => ir({ data: d === hoje ? null : d })

  const daPessoa = (dono: string, participantes: string[] = []) =>
    pessoa === 'todos' || dono === pessoa || participantes.includes(pessoa)
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome]))
  const visiveis = compromissos.filter((c) => daPessoa(c.dono_id, c.pessoas))
  const blocos = ocupado.filter((o) => daPessoa(o.dono_id))
  const tarefasVisiveis = tarefas.filter((t) => pessoa === 'todos' || t.pessoas.includes(pessoa))

  const doDia = (dia: string) =>
    visiveis
      .filter((c) => diasOcupados(c.inicio, c.fim).includes(dia))
      .sort(
        (a, b) => Number(b.dia_inteiro) - Number(a.dia_inteiro) || a.inicio.localeCompare(b.inicio),
      )
  const ocupadoDoDia = (dia: string) =>
    blocos.filter((o) => diasOcupados(o.inicio, o.fim).includes(dia))
  const tarefasDoDia = (dia: string) => tarefasVisiveis.filter((t) => t.prazo === dia)

  const nomeVisao = { dia: 'Dia anterior', semana: 'Semana anterior', mes: 'Mês anterior' }[visao]
  const nomeProxima = { dia: 'Próximo dia', semana: 'Próxima semana', mes: 'Próximo mês' }[visao]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Visão"
          className="border-border bg-card flex rounded-full border p-0.5"
        >
          {(Object.keys(VISOES_AGENDA) as VisaoAgenda[]).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={visao === v}
              onClick={() => ir({ visao: v === 'semana' ? null : v })}
              className={cn(
                'focus-visible:ring-azul-violeta min-h-9 rounded-full px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                visao === v
                  ? 'bg-[var(--menu-ativo)] text-white'
                  : 'text-foreground hover:bg-muted',
              )}
            >
              {VISOES_AGENDA[v]}
            </button>
          ))}
        </div>
        <div className="border-border flex items-center rounded-full border">
          <Button
            variant="fantasma"
            size="sm"
            aria-label={nomeVisao}
            onClick={() => irData(navegarVisao(visao, data, -1))}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <span className="min-w-40 text-center text-sm font-medium" aria-live="polite">
            {visao === 'dia' && `${nomeDia(data)}, `}
            {tituloVisao(visao, data)}
          </span>
          <Button
            variant="fantasma"
            size="sm"
            aria-label={nomeProxima}
            onClick={() => irData(navegarVisao(visao, data, 1))}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        {!dias.includes(hoje) && (
          <Button variant="fantasma" size="sm" onClick={() => ir({ data: null })}>
            Hoje
          </Button>
        )}
        <select
          aria-label="Mês"
          className={classeSelect}
          value={mes}
          onChange={(e) => irData(trocarMesAno(data, ano, Number(e.target.value)))}
        >
          {NOMES_MES.map((n, i) => (
            <option key={n} value={i + 1}>
              {n}
            </option>
          ))}
        </select>
        <select
          aria-label="Ano"
          className={classeSelect}
          value={ano}
          onChange={(e) => irData(trocarMesAno(data, Number(e.target.value), mes))}
        >
          {anos.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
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

      {visao === 'mes' ? (
        <div className="overflow-x-auto">
          <div className="grid grid-cols-7 gap-1 sm:min-w-[44rem] sm:gap-1.5">
            {NOMES_DIA.map((n) => (
              <div
                key={n}
                className="text-muted-foreground px-1 text-center text-xs font-medium uppercase sm:text-left"
              >
                {n}
              </div>
            ))}
            {dias.map((dia) => {
              const itens = doDia(dia)
              const ocupados = ocupadoDoDia(dia)
              const total = itens.length + ocupados.length
              const nTarefas = tarefasDoDia(dia).length
              const foraDoMes = Number(dia.slice(5, 7)) !== mes
              const ehHoje = dia === hoje
              return (
                <section
                  key={dia}
                  aria-label={`${nomeDia(dia)} ${dia.slice(8, 10)}/${dia.slice(5, 7)}`}
                  className={cn(
                    'rounded-campo flex min-h-14 flex-col gap-1 p-1 sm:min-h-28 sm:p-1.5',
                    foraDoMes ? 'bg-muted/25 opacity-60' : 'bg-muted/50',
                    ehHoje && 'ring-azul-violeta ring-2',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => ir({ visao: 'dia', data: dia === hoje ? null : dia })}
                    aria-label={`Abrir o dia ${dia.slice(8, 10)}/${dia.slice(5, 7)}`}
                    className={cn(
                      'hover:bg-muted min-h-8 self-center rounded-full px-1.5 text-sm font-semibold tabular-nums sm:min-h-0 sm:self-end',
                      ehHoje && 'text-azul-violeta',
                    )}
                  >
                    {dia.slice(8, 10)}
                  </button>
                  {/* Celular: só a quantidade; toque no dia abre a visão do dia. */}
                  {total + nTarefas > 0 && (
                    <span
                      className="bg-azul-violeta mx-auto size-1.5 rounded-full sm:hidden"
                      aria-hidden
                    />
                  )}
                  <ul className="hidden flex-col gap-1 sm:flex">
                    {itens.slice(0, 3).map((c) => (
                      <li key={c.id}>
                        <CartaoCompromisso c={c} dia={dia} mostrarDono={false} compacto />
                      </li>
                    ))}
                    {itens.length < 3 &&
                      ocupados.slice(0, 3 - itens.length).map((o) => (
                        <li
                          key={o.chave}
                          className="border-border text-muted-foreground truncate rounded-lg border border-dashed px-1.5 py-1 text-xs"
                        >
                          Ocupado · {o.dono.split(' ')[0]}
                        </li>
                      ))}
                  </ul>
                  {(total > 3 || nTarefas > 0) && (
                    <button
                      type="button"
                      onClick={() => ir({ visao: 'dia', data: dia === hoje ? null : dia })}
                      className="text-muted-foreground hover:text-foreground mt-auto hidden text-left text-xs sm:block"
                    >
                      {total > 3 && `+${total - 3} mais`}
                      {total > 3 && nTarefas > 0 && ' · '}
                      {nTarefas > 0 && `${nTarefas} tarefa(s)`}
                    </button>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            'grid gap-3',
            visao === 'semana' && 'sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7',
          )}
        >
          {dias.map((dia) => {
            const itens = doDia(dia)
            const ocupados = ocupadoDoDia(dia)
            const tarefasDia = tarefasDoDia(dia)
            const ehHoje = dia === hoje
            return (
              <section
                key={dia}
                aria-label={`${nomeDia(dia)} ${dia.slice(8, 10)}/${dia.slice(5, 7)}`}
                className={cn(
                  'bg-muted/50 rounded-cartao flex min-h-40 flex-col gap-2 p-2',
                  visao === 'dia' && 'p-4',
                  ehHoje && visao === 'semana' && 'ring-azul-violeta ring-2',
                )}
              >
                {visao === 'semana' && (
                  <header className="flex items-baseline justify-between px-1">
                    <span className="text-muted-foreground text-xs font-medium uppercase">
                      {nomeDia(dia)}
                    </span>
                    <button
                      type="button"
                      onClick={() => ir({ visao: 'dia', data: dia === hoje ? null : dia })}
                      aria-label={`Abrir o dia ${dia.slice(8, 10)}/${dia.slice(5, 7)}`}
                      className={cn(
                        'hover:bg-muted rounded-full px-1.5 text-lg font-semibold tabular-nums',
                        ehHoje && 'text-azul-violeta',
                      )}
                    >
                      {dia.slice(8, 10)}
                    </button>
                  </header>
                )}
                {visao === 'dia' && itens.length + ocupados.length === 0 && (
                  <p className="text-muted-foreground text-sm">Nenhum compromisso neste dia.</p>
                )}
                <ul className={cn('flex flex-col gap-1.5', visao === 'dia' && 'gap-2 sm:text-sm')}>
                  {itens.map((c) => (
                    <li key={c.id}>
                      <CartaoCompromisso
                        c={c}
                        dia={dia}
                        mostrarDono={pessoa === 'todos'}
                        grande={visao === 'dia'}
                        nomes={nomes}
                      />
                    </li>
                  ))}
                  {ocupados.map((o) => (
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
                {visao === 'dia' && tarefasDia.length > 0 && (
                  <div className="border-border mt-2 border-t pt-3">
                    <p className="text-muted-foreground mb-1.5 flex items-center gap-1 text-xs font-medium uppercase">
                      <ListTodo className="size-3.5" aria-hidden /> Tarefas com prazo neste dia
                    </p>
                    <ul className="space-y-1 text-sm">
                      {tarefasDia.map((t) => (
                        <li key={t.id}>
                          <Link href="/agenda/tarefas" className="hover:underline">
                            {t.hora ? `${t.hora.slice(0, 5)} · ` : ''}
                            {t.titulo}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {visao === 'semana' && tarefasDia.length > 0 && (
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
      )}
    </div>
  )
}
