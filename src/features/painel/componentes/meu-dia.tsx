import Link from 'next/link'
import { CalendarClock, CheckSquare, RefreshCw, Target } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { contextoClientes } from '@/features/clientes/dados'
import { hojeSP } from '@/features/comercial/periodo'
import { formatarValorMeta, infoIndicador } from '@/features/metas/componentes/formato'
import { situacaoMeta } from '@/features/metas/esquemas'
import { formatarData } from '@/lib/formatadores'

type Tarefa = {
  id: string
  titulo: string
  prazo: string
  hora: string | null
  cliente: string | null
}
type Compromisso = {
  id: string
  titulo: string
  inicio: string
  dia_inteiro: boolean
  local: string | null
}
type Renovacao = { id: string; fim_vigencia: string; cliente: string; ramo: string }
type Painel = {
  tarefas_atrasadas: number
  tarefas_hoje: number
  tarefas: Tarefa[]
  compromissos: Compromisso[]
  renovacoes_30d: number
  renovacoes: Renovacao[]
  parcelas_atrasadas: number
  valor_atrasado: number
  sinistros_abertos: number
  oportunidades_abertas: number
  comissao_mes: number
}

const hora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso))

function Bloco({
  titulo,
  icone: Icone,
  href,
  vazio,
  children,
}: {
  titulo: string
  icone: React.ComponentType<{ className?: string }>
  href: string
  vazio: string | null
  children: React.ReactNode
}) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-estrutura flex items-center gap-2 font-semibold">
          <Icone className="size-4" aria-hidden /> {titulo}
        </h2>
        <Link
          href={href}
          className="text-muted-foreground text-sm underline-offset-4 hover:underline"
        >
          Ver tudo
        </Link>
      </div>
      {vazio ? <p className="text-muted-foreground text-sm">{vazio}</p> : children}
    </Card>
  )
}

/** Resumo do dia de quem está logado (Início). */
export async function MeuDia() {
  const { supabase, perfil } = await contextoClientes()
  const hoje = hojeSP()
  const [{ data }, metas] = await Promise.all([
    supabase.rpc('painel_inicio'),
    supabase.rpc('metas_com_progresso', { p_situacao: 'atuais', p_usuario: perfil.id }),
  ])
  if (!data) return null
  const p = data as unknown as Painel
  const minhasMetas = (metas.data ?? [])
    .filter((m) => m.ativa && m.inicio <= hoje && m.fim >= hoje)
    .slice(0, 4)

  return (
    <div className="space-y-6">
      <section aria-label="Indicadores do dia" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoIndicador
          destaque
          rotulo="Tarefas para hoje"
          valor={p.tarefas_hoje + p.tarefas_atrasadas}
          detalhe={p.tarefas_atrasadas ? `${p.tarefas_atrasadas} atrasada(s)` : 'Nenhuma atrasada'}
          href="/agenda/tarefas"
        />
        <CartaoIndicador
          rotulo="Renovações em 30 dias"
          valor={p.renovacoes_30d}
          detalhe="Suas e sem responsável"
          href="/renovacoes"
        />
        <CartaoIndicador
          rotulo="Sua comissão no mês"
          valor={<ValorReais valor={Number(p.comissao_mes)} />}
          detalhe="Prevista, seguros e crédito"
          href="/financeiro"
        />
        <CartaoIndicador
          rotulo="Parcelas em atraso"
          valor={p.parcelas_atrasadas}
          detalhe={<ValorReais valor={Number(p.valor_atrasado)} />}
          href="/financeiro"
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Bloco
          titulo="Agenda de hoje"
          icone={CalendarClock}
          href="/agenda"
          vazio={p.compromissos.length ? null : 'Nada marcado para hoje.'}
        >
          <ul className="divide-border divide-y text-sm">
            {p.compromissos.map((c) => (
              <li key={c.id} className="flex gap-3 py-2">
                <span className="text-muted-foreground w-14 shrink-0 tabular-nums">
                  {c.dia_inteiro ? 'Dia todo' : hora(c.inicio)}
                </span>
                <Link href={`/agenda/${c.id}`} className="min-w-0 flex-1 truncate hover:underline">
                  {c.titulo}
                  {c.local && <span className="text-muted-foreground"> · {c.local}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Bloco>

        <Bloco
          titulo="Tarefas"
          icone={CheckSquare}
          href="/agenda/tarefas"
          vazio={p.tarefas.length ? null : 'Nenhuma tarefa para hoje. 🎉'}
        >
          <ul className="divide-border divide-y text-sm">
            {p.tarefas.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 truncate">
                  {t.titulo}
                  {t.cliente && <span className="text-muted-foreground"> · {t.cliente}</span>}
                </span>
                {t.prazo < hoje ? (
                  <Badge tom="erro">{formatarData(t.prazo)}</Badge>
                ) : (
                  <span className="text-muted-foreground tabular-nums">
                    {t.hora?.slice(0, 5) ?? 'Hoje'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Bloco>

        <Bloco
          titulo="Renovações chegando"
          icone={RefreshCw}
          href="/renovacoes"
          vazio={p.renovacoes.length ? null : 'Nenhuma renovação nos próximos 30 dias.'}
        >
          <ul className="divide-border divide-y text-sm">
            {p.renovacoes.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 truncate">
                  {r.cliente}
                  <span className="text-muted-foreground"> · {r.ramo}</span>
                </span>
                <Badge tom={r.fim_vigencia < hoje ? 'erro' : 'atencao'}>
                  {formatarData(r.fim_vigencia)}
                </Badge>
              </li>
            ))}
          </ul>
        </Bloco>

        <Bloco
          titulo="Suas metas"
          icone={Target}
          href="/metas"
          vazio={minhasMetas.length ? null : 'Nenhuma meta em andamento.'}
        >
          <ul className="space-y-3 text-sm">
            {minhasMetas.map((m) => {
              const s = situacaoMeta({
                realizado: Number(m.realizado),
                valor_alvo: Number(m.valor_alvo),
                esperado_hoje: Number(m.esperado_hoje),
                inicio: m.inicio,
                fim: m.fim,
                hoje,
              })
              const pct = Math.min(100, Math.max(0, Number(m.percentual)))
              return (
                <li key={m.id}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {m.titulo ?? infoIndicador(m.indicador).rotulo}
                    </span>
                    <Badge tom={s.tom}>{s.rotulo}</Badge>
                  </div>
                  <div className="bg-muted mt-1.5 h-2 overflow-hidden rounded-full">
                    <div
                      className="h-full rounded-full bg-[var(--menu-ativo)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs tabular-nums">
                    {formatarValorMeta(m.indicador, Number(m.realizado))} de{' '}
                    {formatarValorMeta(m.indicador, Number(m.valor_alvo))}
                  </p>
                </li>
              )
            })}
          </ul>
        </Bloco>
      </div>

      {(p.sinistros_abertos > 0 || p.oportunidades_abertas > 0) && (
        <p className="text-muted-foreground text-sm">
          Você também tem{' '}
          <Link href="/comercial" className="underline">
            {p.oportunidades_abertas} oportunidade(s) em aberto
          </Link>{' '}
          e{' '}
          <Link href="/sinistros" className="underline">
            {p.sinistros_abertos} sinistro(s) em andamento
          </Link>
          .
        </p>
      )}
    </div>
  )
}
