'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  CalendarPlus,
  ChevronDown,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatarData } from '@/lib/formatadores'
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
import { CaixaConcluir, DialogoTarefa, type LinhaTarefa } from './tarefas'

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
/** Tarefa na agenda (Módulo 36): aparece no dia do prazo, junto com os compromissos. */
export type TarefaDoDia = LinhaTarefa & {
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
            {c.privado && <span className="font-medium">Particular</span>}
            {!c.privado && TIPOS_COMPROMISSO[c.tipo as TipoCompromisso] && c.tipo !== 'reuniao' && (
              <span>{TIPOS_COMPROMISSO[c.tipo as TipoCompromisso]}</span>
            )}
          </span>
        </>
      )}
    </Link>
  )
}

function CartaoTarefa({
  t,
  compacto,
  grande,
  mostrarDono,
  nomes,
  atrasada,
  prazo,
  aoAbrir,
}: {
  t: TarefaDoDia
  /** Data do prazo, para as tarefas fora do calendário. */
  prazo?: string
  compacto?: boolean
  grande?: boolean
  mostrarDono?: boolean
  nomes?: Map<string, string>
  atrasada?: boolean
  aoAbrir: () => void
}) {
  const [marcada, setMarcada] = useState(t.status === 'concluida')
  const quem = t.pessoas
    .map((id) => nomes?.get(id)?.split(' ')[0])
    .filter(Boolean)
    .join(', ')
  return (
    <div
      className={cn(
        'border-border bg-card hover:bg-muted flex items-start gap-1.5 rounded-lg border border-dashed text-xs',
        compacto ? 'px-1.5 py-1' : grande ? 'px-3 py-2 sm:text-sm' : 'px-2 py-1.5',
        marcada && 'opacity-60',
      )}
      data-testid="tarefa-agenda"
    >
      <CaixaConcluir
        t={t}
        marcada={marcada}
        aoMarcar={setMarcada}
        className={compacto ? 'size-3.5' : 'mt-0.5 size-4'}
      />
      <button
        type="button"
        onClick={aoAbrir}
        className="min-w-0 flex-1 text-left focus-visible:underline focus-visible:outline-none"
      >
        {compacto ? (
          <span className={cn('block truncate font-medium', marcada && 'line-through')}>
            {t.hora ? `${t.hora.slice(0, 5)} ` : ''}
            {t.titulo}
          </span>
        ) : (
          <>
            <span className="text-muted-foreground flex items-center gap-1 tabular-nums">
              <ListTodo className="size-3" aria-hidden />
              {prazo
                ? `${prazo}${t.hora ? ` ${t.hora.slice(0, 5)}` : ''}`
                : t.hora
                  ? t.hora.slice(0, 5)
                  : 'Tarefa'}
              {atrasada && <span className="text-status-erro">· atrasada</span>}
            </span>
            <span className={cn('line-clamp-2 font-medium', marcada && 'line-through')}>
              {t.titulo}
            </span>
            {(t.clientes || (mostrarDono && quem)) && (
              <span className="text-muted-foreground mt-0.5 block truncate">
                {[mostrarDono ? quem : null, t.clientes?.nome].filter(Boolean).join(' · ')}
              </span>
            )}
          </>
        )}
      </button>
    </div>
  )
}

/** Horário para ordenar o dia: dia inteiro e tarefa sem hora primeiro, depois pela hora. */
const chaveOrdem = (
  x: { tipo: 'c'; c: ItemAgenda } | { tipo: 't'; t: TarefaDoDia },
  dia: string,
) =>
  x.tipo === 'c'
    ? x.c.dia_inteiro
      ? '0'
      : `1${partesSP(x.c.inicio).dia === dia ? partesSP(x.c.inicio).hora : '00:00'}`
    : x.t.hora
      ? `1${x.t.hora.slice(0, 5)}`
      : '0'

/** Tarefas atrasadas e sem data, acima do calendário. */
function TarefasPendentes({
  tarefas,
  hoje,
  nomes,
  mostrarDono,
  aoAbrir,
}: {
  tarefas: TarefaDoDia[]
  hoje: string
  nomes: Map<string, string>
  mostrarDono: boolean
  aoAbrir: (t: TarefaDoDia) => void
}) {
  const atrasadas = tarefas.filter((t) => t.prazo && t.prazo < hoje)
  const semData = tarefas.filter((t) => !t.prazo)
  if (atrasadas.length + semData.length === 0) return null
  const grupo = (titulo: string, lista: TarefaDoDia[], erro?: boolean) =>
    lista.length > 0 && (
      <div className="space-y-1.5">
        <p className={cn('text-xs font-semibold uppercase', erro && 'text-status-erro')}>
          {titulo} <span className="text-muted-foreground font-normal">({lista.length})</span>
        </p>
        <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((t) => (
            <li key={t.id}>
              <CartaoTarefa
                t={t}
                nomes={nomes}
                mostrarDono={mostrarDono}
                prazo={t.prazo ? formatarData(t.prazo) : undefined}
                atrasada={erro}
                aoAbrir={() => aoAbrir(t)}
              />
            </li>
          ))}
        </ul>
      </div>
    )
  return (
    <details
      className="border-border bg-card rounded-cartao group border p-3"
      open={atrasadas.length > 0}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
        <ListTodo className="size-4" aria-hidden />
        Tarefas pendentes fora do calendário
        <span className="text-muted-foreground font-normal">
          {[
            atrasadas.length > 0 && `${atrasadas.length} atrasada(s)`,
            semData.length > 0 && `${semData.length} sem data`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <ChevronDown
          className="ml-auto size-4 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="mt-3 space-y-3">
        {grupo('Atrasadas', atrasadas, true)}
        {grupo('Sem data', semData)}
      </div>
    </details>
  )
}

/** Agenda nas visões dia, semana e mês (D141), com compromissos e tarefas juntos (Módulo 36). */
export function AgendaPeriodo({
  visao,
  data,
  dias,
  hoje,
  compromissos,
  ocupado,
  tarefas,
  pendentes,
  pessoas,
  usuarioId,
  ehAdmin,
  tarefaAberta,
}: {
  visao: VisaoAgenda
  data: string
  dias: string[]
  hoje: string
  compromissos: ItemAgenda[]
  ocupado: BlocoOcupado[]
  tarefas: TarefaDoDia[]
  /** Atrasadas e sem data (não aparecem em nenhum dia do período). */
  pendentes: TarefaDoDia[]
  pessoas: { id: string; nome: string }[]
  usuarioId: string
  ehAdmin: boolean
  /** Tarefa aberta pelo endereço (?tarefa=id), vinda de um aviso ou do Jarvis. */
  tarefaAberta: TarefaDoDia | null
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [carregando, iniciar] = useTransition()
  const [aberta, setAberta] = useState<TarefaDoDia | 'nova' | null>(tarefaAberta)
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
  const daPessoaTarefa = (t: TarefaDoDia) => pessoa === 'todos' || t.pessoas.includes(pessoa)
  const tarefasVisiveis = tarefas.filter(daPessoaTarefa)
  const pendentesVisiveis = pendentes.filter(daPessoaTarefa)

  function fecharTarefa() {
    setAberta(null)
    if (params.get('tarefa')) ir({ tarefa: null })
  }

  const doDia = (dia: string) =>
    visiveis
      .filter((c) => diasOcupados(c.inicio, c.fim).includes(dia))
      .sort(
        (a, b) => Number(b.dia_inteiro) - Number(a.dia_inteiro) || a.inicio.localeCompare(b.inicio),
      )
  const ocupadoDoDia = (dia: string) =>
    blocos.filter((o) => diasOcupados(o.inicio, o.fim).includes(dia))
  const tarefasDoDia = (dia: string) => tarefasVisiveis.filter((t) => t.prazo === dia)
  /** Compromissos e tarefas do dia, na ordem do horário. */
  const itensDoDia = (dia: string) =>
    [
      ...doDia(dia).map((c) => ({ tipo: 'c' as const, c })),
      ...tarefasDoDia(dia).map((t) => ({ tipo: 't' as const, t })),
    ].sort((a, b) => chaveOrdem(a, dia).localeCompare(chaveOrdem(b, dia)))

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
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="ml-auto">
              <Plus aria-hidden /> Novo <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link href="/agenda/novo">
                <CalendarPlus aria-hidden /> Compromisso
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setAberta('nova')}>
              <ListTodo aria-hidden /> Tarefa
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <TarefasPendentes
        tarefas={pendentesVisiveis}
        hoje={hoje}
        nomes={nomes}
        mostrarDono={pessoa === 'todos'}
        aoAbrir={setAberta}
      />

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
              const itens = itensDoDia(dia)
              const ocupados = ocupadoDoDia(dia)
              const total = itens.length + ocupados.length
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
                  {total > 0 && (
                    <span
                      className="bg-azul-violeta mx-auto size-1.5 rounded-full sm:hidden"
                      aria-hidden
                    />
                  )}
                  <ul className="hidden flex-col gap-1 sm:flex">
                    {itens.slice(0, 3).map((x) => (
                      <li key={x.tipo === 'c' ? x.c.id : `t${x.t.id}`}>
                        {x.tipo === 'c' ? (
                          <CartaoCompromisso c={x.c} dia={dia} mostrarDono={false} compacto />
                        ) : (
                          <CartaoTarefa t={x.t} compacto aoAbrir={() => setAberta(x.t)} />
                        )}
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
                  {total > 3 && (
                    <button
                      type="button"
                      onClick={() => ir({ visao: 'dia', data: dia === hoje ? null : dia })}
                      className="text-muted-foreground hover:text-foreground mt-auto hidden text-left text-xs sm:block"
                    >
                      +{total - 3} mais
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
            const itens = itensDoDia(dia)
            const ocupados = ocupadoDoDia(dia)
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
                  <p className="text-muted-foreground text-sm">
                    Nenhum compromisso ou tarefa neste dia.
                  </p>
                )}
                <ul className={cn('flex flex-col gap-1.5', visao === 'dia' && 'gap-2 sm:text-sm')}>
                  {itens.map((x) =>
                    x.tipo === 'c' ? (
                      <li key={x.c.id}>
                        <CartaoCompromisso
                          c={x.c}
                          dia={dia}
                          mostrarDono={pessoa === 'todos'}
                          grande={visao === 'dia'}
                          nomes={nomes}
                        />
                      </li>
                    ) : (
                      <li key={`t${x.t.id}`}>
                        <CartaoTarefa
                          t={x.t}
                          grande={visao === 'dia'}
                          mostrarDono={pessoa === 'todos'}
                          nomes={nomes}
                          atrasada={!!x.t.prazo && x.t.prazo < hoje && x.t.status !== 'concluida'}
                          aoAbrir={() => setAberta(x.t)}
                        />
                      </li>
                    ),
                  )}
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
              </section>
            )
          })}
        </div>
      )}

      <DialogoTarefa
        aberto={!!aberta}
        aoFechar={fecharTarefa}
        tarefa={aberta === 'nova' ? null : aberta}
        corretores={pessoas}
        usuarioId={usuarioId}
        podeExcluir={
          aberta !== null && aberta !== 'nova' && (aberta.criado_por === usuarioId || ehAdmin)
        }
      />
    </div>
  )
}
