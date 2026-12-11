import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { ListaFaturas } from '@/features/faturamento/componentes/lista-faturas'
import { NaoIdentificadas } from '@/features/faturamento/componentes/nao-identificadas'
import { UltimasEnviadas } from '@/features/faturamento/componentes/ultimas-enviadas'
import {
  competenciaDoMes,
  lerFiltroFatura,
  lerMesFatura,
  navegarMes,
  PRIMEIRO_MES_FATURA,
  percentualEnviadas,
  resumir,
  tituloMes,
  vencimentoDoMes,
} from '@/features/faturamento/periodo'
import { formatarData } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Faturamento' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)
const hojeSP = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

function Numero({ valor, rotulo, tom }: { valor: number | string; rotulo: string; tom?: string }) {
  return (
    <div className="rounded-campo bg-muted px-4 py-3">
      <span className={`block text-2xl font-semibold tabular-nums ${tom ?? ''}`}>{valor}</span>
      <span className="text-muted-foreground block text-sm">{rotulo}</span>
    </div>
  )
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const mes = lerMesFatura(texto(p.mes), hojeSP())
  const competencia = competenciaDoMes(mes)
  const { supabase, perfil } = await contextoClientes()
  const [{ data }, { data: naoIdentificadas }, { data: aguardando }, { data: ultimas }] =
    await Promise.all([
      supabase.rpc('faturas_do_mes', { p_competencia: competencia }),
      supabase.rpc('faturas_nao_identificadas', { p_mes: `${mes}-01` }),
      supabase.rpc('faturas_fila_aguardando'),
      // Últimas enviadas (Módulo 29C): as 5 mais recentes, de qualquer mês.
      supabase
        .from('faturas')
        .select(
          'id, enviada_em, valor, email_links, enviada_por_nome, competencia, apolices(numero_apolice, clientes(nome), seguradoras(nome), ramos(nome)), perfis!faturas_enviada_por_fkey(nome)',
        )
        .eq('situacao', 'enviada')
        .not('enviada_em', 'is', null)
        .order('enviada_em', { ascending: false })
        .limit(5),
    ])
  const linhas = data ?? []
  const r = resumir(linhas)
  const pct = percentualEnviadas(r)

  return (
    <div className="space-y-5">
      <nav aria-label="Mês" className="flex flex-wrap items-center gap-2">
        {mes > PRIMEIRO_MES_FATURA ? (
          <Button asChild size="sm" variant="fantasma" aria-label="Mês anterior">
            <Link href={`/faturamento?mes=${navegarMes(mes, -1)}`}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button size="sm" variant="fantasma" aria-label="Mês anterior" disabled>
            <ChevronLeft aria-hidden />
          </Button>
        )}
        <div className="min-w-48 text-center">
          <p className="font-medium first-letter:uppercase">Faturas de {tituloMes(mes)}</p>
          <p className="text-muted-foreground text-xs">
            Averbações de {tituloMes(competencia.slice(0, 7))} · vencem até{' '}
            {formatarData(vencimentoDoMes(mes))}
          </p>
        </div>
        <Button asChild size="sm" variant="fantasma" aria-label="Próximo mês">
          <Link href={`/faturamento?mes=${navegarMes(mes, 1)}`}>
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      </nav>

      <section aria-label="Resumo" className="space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Numero valor={`${pct}%`} rotulo="enviadas" />
          <Numero valor={r.enviadas} rotulo="enviadas" />
          <Numero
            valor={r.faltam}
            rotulo="falta enviar"
            tom={r.faltam > 0 ? 'text-status-atencao' : undefined}
          />
          <Numero valor={r.sem_movimento} rotulo="sem movimento" />
        </div>
        <div
          role="progressbar"
          aria-label="Faturas enviadas"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="bg-muted h-2 overflow-hidden rounded-full"
        >
          <div className="bg-status-ok h-full rounded-full" style={{ width: `${pct}%` }} />
        </div>
      </section>

      <UltimasEnviadas
        itens={(ultimas ?? []).map((f) => {
          const a = f.apolices as unknown as {
            numero_apolice: string | null
            clientes: { nome: string } | null
            seguradoras: { nome: string } | null
            ramos: { nome: string } | null
          } | null
          const links = (f.email_links ?? {}) as Record<string, string>
          return {
            id: f.id,
            cliente: a?.clientes?.nome ?? '—',
            apolice: [a?.ramos?.nome, a?.numero_apolice, a?.seguradoras?.nome]
              .filter(Boolean)
              .join(' · '),
            valor: f.valor,
            enviadaEm: f.enviada_em!,
            por: (f.perfis as unknown as { nome: string } | null)?.nome ?? f.enviada_por_nome,
            link: links[perfil.id] ?? null,
          }
        })}
      />

      <NaoIdentificadas emails={naoIdentificadas ?? []} aguardando={aguardando ?? 0} />

      <ListaFaturas
        linhas={linhas}
        competencia={competencia}
        filtroInicial={lerFiltroFatura(texto(p.situacao))}
      />
    </div>
  )
}

export default function PaginaFaturamento({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Faturamento"
        descricao="Faturas mensais das apólices de transporte (abertas/averbáveis). O cliente averba no mês e a fatura vence no fim do mês seguinte. E-mails de fatura enviados aos clientes marcam sozinhos."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
