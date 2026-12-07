import { Suspense } from 'react'
import type { Metadata } from 'next'
import { contextoClientes } from '@/features/clientes/dados'
import { hojeSP, intervaloPeriodo } from '@/features/comercial/periodo'
import { formatarValorMeta, infoIndicador } from '@/features/metas/componentes/formato'
import { situacaoMeta } from '@/features/metas/esquemas'
import { AtualizarTv } from '@/features/painel/componentes/atualizar-tv'
import { formatarMoeda } from '@/lib/formatadores'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Modo TV' }

const COR: Record<string, string> = {
  ok: 'bg-emerald-400',
  atencao: 'bg-amber-400',
  erro: 'bg-rose-400',
  neutro: 'bg-white/40',
  destaque: 'bg-white',
}

function Numero({
  rotulo,
  valor,
  detalhe,
}: {
  rotulo: string
  valor: React.ReactNode
  detalhe?: string
}) {
  return (
    <div className="rounded-3xl bg-white/10 p-6">
      <p className="text-lg text-white/70">{rotulo}</p>
      <p className="mt-1 text-5xl font-semibold tabular-nums">{valor}</p>
      {detalhe && <p className="mt-1 text-base text-white/60">{detalhe}</p>}
    </div>
  )
}

async function Painel() {
  const { supabase } = await contextoClientes()
  const hoje = hojeSP()
  const { inicio, fim } = intervaloPeriodo('mes')
  const [metas, ranking, renov, fin, sin] = await Promise.all([
    supabase.rpc('metas_com_progresso', { p_situacao: 'atuais' }),
    supabase.rpc('relatorio', {
      p_base: 'producao',
      p_inicio: inicio,
      p_fim: fim,
      p_agrupar: 'corretor',
    }),
    supabase.rpc('indicadores_renovacoes', { p_mes: hoje }),
    supabase.rpc('indicadores_financeiro', { p_mes: hoje }),
    supabase.rpc('indicadores_sinistros', { p_ano: Number(hoje.slice(0, 4)) }),
  ])
  const ativas = (metas.data ?? [])
    .filter((m) => m.ativa && m.inicio <= hoje && m.fim >= hoje)
    .slice(0, 8)
  const r = (renov.data ?? {}) as unknown as Record<string, number>
  const f = (fin.data ?? {}) as unknown as Record<string, number>
  const mes = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date())
  return (
    <div className="grid flex-1 gap-8 xl:grid-cols-[3fr_2fr]">
      <section aria-label="Metas" className="space-y-5">
        <h2 className="text-2xl font-semibold text-white/80">Metas</h2>
        {ativas.length === 0 && <p className="text-xl text-white/60">Nenhuma meta em andamento.</p>}
        {ativas.map((m) => {
          const s = situacaoMeta({
            realizado: Number(m.realizado),
            valor_alvo: Number(m.valor_alvo),
            esperado_hoje: Number(m.esperado_hoje),
            inicio: m.inicio,
            fim: m.fim,
            hoje,
          })
          return (
            <div key={m.id}>
              <div className="flex items-baseline justify-between gap-4">
                <p className="truncate text-2xl">
                  <span className="font-semibold">
                    {m.usuario_id ? m.usuario.split(' ')[0] : 'Equipe'}
                  </span>
                  <span className="text-white/70">
                    {' '}
                    · {m.titulo ?? infoIndicador(m.indicador).rotulo}
                  </span>
                </p>
                <p className="shrink-0 text-xl text-white/80 tabular-nums">
                  {formatarValorMeta(m.indicador, Number(m.realizado))} /{' '}
                  {formatarValorMeta(m.indicador, Number(m.valor_alvo))}
                </p>
              </div>
              <div className="relative mt-2 h-6 overflow-hidden rounded-full bg-white/15">
                <div
                  className={cn('h-full rounded-full', COR[s.tom])}
                  style={{ width: `${Math.min(100, Number(m.percentual))}%` }}
                />
                <span className="absolute inset-y-0 right-3 flex items-center text-sm font-semibold">
                  {String(Number(m.percentual)).replace('.', ',')}%
                </span>
              </div>
            </div>
          )
        })}
      </section>
      <div className="space-y-6">
        <section aria-label="Produção do mês" className="rounded-3xl bg-white/10 p-6">
          <h2 className="text-xl text-white/70 first-letter:uppercase">Produção de {mes}</h2>
          <ol className="mt-3 space-y-2">
            {(ranking.data ?? []).map((l, i) => (
              <li key={l.chave} className="flex items-baseline gap-3 text-2xl">
                <span className="w-8 text-white/50 tabular-nums">{i + 1}º</span>
                <span className="min-w-0 flex-1 truncate">{l.rotulo}</span>
                <span className="tabular-nums">{formatarMoeda(Number(l.valor_a))}</span>
              </li>
            ))}
            {!ranking.data?.length && (
              <li className="text-xl text-white/60">Nenhuma apólice no mês ainda.</li>
            )}
          </ol>
        </section>
        <div className="grid grid-cols-2 gap-4">
          <Numero
            rotulo="Renovações do mês"
            valor={`${r.renovadas ?? 0}/${r.total ?? 0}`}
            detalhe={`${r.abertas ?? 0} em aberto`}
          />
          <Numero rotulo="Parcelas em atraso" valor={f.parcelas_atrasadas ?? 0} />
          <Numero rotulo="Sinistros em andamento" valor={sin.data?.abertos ?? 0} />
          <Numero rotulo="Renovações perdidas" valor={r.perdidas ?? 0} />
        </div>
      </div>
    </div>
  )
}

/** Tela para a TV do escritório: metas, ranking do mês e números do dia, atualizando sozinha. */
export default function PaginaTv() {
  return (
    <main className="from-marinho to-azul-violeta flex min-h-dvh flex-col gap-8 bg-linear-to-br p-10 text-white">
      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold">Bússola · Uniforte</h1>
        <p className="text-4xl font-semibold">
          <AtualizarTv />
        </p>
      </header>
      <Suspense fallback={<p className="text-2xl text-white/60">Carregando…</p>}>
        <Painel />
      </Suspense>
    </main>
  )
}
