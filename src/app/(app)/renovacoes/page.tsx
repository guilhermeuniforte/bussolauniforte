import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { autorDoMovimento, tomDoMovimento } from '@/features/andamentos/tipos'
import {
  Renovacoes90Dias,
  type LinhaRenovacao90,
} from '@/features/renovacoes/componentes/renovacoes-90-dias'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { BotaoRodarRotina } from '@/features/renovacoes/componentes/botao-rodar-rotina'
import { PainelRenovacoes } from '@/features/renovacoes/componentes/painel-renovacoes'
import {
  buscarRenovacoes,
  indicadoresRenovacoes,
  mesAtual,
  opcoesFiltro,
} from '@/features/renovacoes/dados'
import {
  MOTIVOS_PERDA,
  mesParaData,
  nomeMes,
  type MotivoPerda,
} from '@/features/renovacoes/esquemas'

export const metadata: Metadata = { title: 'Renovações' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)
const uuid = (v: string | string[] | undefined) =>
  typeof v === 'string' && z.uuid().safeParse(v).success ? v : null

async function Proximos90() {
  const { supabase } = await contextoClientes()
  const { data } = await supabase.rpc('renovacoes_proximas', { p_dias: 90 })
  const linhas = data ?? []
  const ids = linhas.map((l) => l.andamento_id).filter((x): x is string => !!x)
  const [movs, { data: perfis }] = await Promise.all([
    ids.length
      ? supabase
          .from('andamento_movimentos')
          .select('id, andamento_id, quando, tipo, pessoa, usuario_id, resumo')
          .in('andamento_id', ids)
          .order('quando', { ascending: false })
          .limit(3000)
          .then((r) => r.data ?? [])
      : Promise.resolve([]),
    supabase.from('perfis').select('id, nome'),
  ])
  const nomes = Object.fromEntries((perfis ?? []).map((x) => [x.id, x.nome]))
  const porCaso = new Map<string, typeof movs>()
  for (const m of movs) porCaso.set(m.andamento_id, [...(porCaso.get(m.andamento_id) ?? []), m])
  const lista: LinhaRenovacao90[] = linhas.map((l) => ({
    ...l,
    movimentos: Number(l.movimentos ?? 0),
    premio_total: Number(l.premio_total ?? 0),
    eventos: (l.andamento_id ? (porCaso.get(l.andamento_id) ?? []) : []).map((m) => ({
      id: m.id,
      quando: m.quando,
      titulo: m.resumo,
      autor: autorDoMovimento(m, nomes),
      tom: tomDoMovimento(m.tipo),
    })),
  }))
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">
        {lista.length} apólice(s) vencem nos próximos 90 dias. A etapa anda sozinha com os e-mails
        de renovação (recebido: Em cotação; proposta enviada ao cliente: Proposta enviada).
      </p>
      <Renovacoes90Dias linhas={lista} />
    </div>
  )
}

function Abas({ visao }: { visao: 'proximos' | 'mes' }) {
  return (
    <nav aria-label="Visão" className="flex flex-wrap gap-2">
      <Button asChild size="sm" variant={visao === 'proximos' ? 'default' : 'contorno'}>
        <Link href="/renovacoes" aria-current={visao === 'proximos' ? 'page' : undefined}>
          Próximos 90 dias
        </Link>
      </Button>
      <Button asChild size="sm" variant={visao === 'mes' ? 'default' : 'contorno'}>
        <Link href="/renovacoes?visao=quadro" aria-current={visao === 'mes' ? 'page' : undefined}>
          Quadro e lista do mês
        </Link>
      </Button>
    </nav>
  )
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const visao = texto(p.visao)
  if (visao !== 'quadro' && visao !== 'lista')
    return (
      <div className="space-y-5">
        <Abas visao="proximos" />
        <Proximos90 />
      </div>
    )
  const { supabase, ehAdmin } = await contextoClientes()

  const mes = mesParaData(texto(p.mes)) ? texto(p.mes)! : null
  const filtros = {
    corretor: uuid(p.corretor),
    seguradora: uuid(p.seguradora),
    ramo: uuid(p.ramo),
  }
  const mesIndicadores = mes ?? mesAtual()
  const [linhas, ind, opcoes] = await Promise.all([
    buscarRenovacoes(supabase, { ...filtros, mes: mesParaData(mes) }),
    indicadoresRenovacoes(supabase, { ...filtros, mes: mesParaData(mesIndicadores) }),
    opcoesFiltro(supabase),
  ])
  const motivo = ind.motivos[0]
  return (
    <div className="space-y-6">
      <Abas visao="mes" />
      <section
        aria-label={`Indicadores de ${nomeMes(mesIndicadores)}`}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <CartaoIndicador
          destaque
          rotulo={`Renovações de ${nomeMes(mesIndicadores).split(' de ')[0].toLowerCase()}`}
          valor={ind.total}
          detalhe={`${ind.abertas} em andamento · ${ind.renovadas} renovada(s)`}
        />
        <CartaoIndicador
          rotulo="Taxa de renovação"
          valor={ind.taxa === null ? '—' : `${String(ind.taxa).replace('.', ',')}%`}
          detalhe={`${ind.renovadas} renovada(s) de ${ind.renovadas + ind.perdidas} concluída(s)`}
        />
        <CartaoIndicador
          rotulo="Prêmio em renovação"
          valor={<ValorReais valor={Number(ind.premio_aberto)} />}
          detalhe="Soma das renovações em andamento"
        />
        <CartaoIndicador
          rotulo="Principal motivo de perda"
          valor={motivo ? (MOTIVOS_PERDA[motivo.motivo as MotivoPerda] ?? motivo.motivo) : '—'}
          detalhe={
            ind.motivos.length
              ? ind.motivos
                  .map((m) => `${MOTIVOS_PERDA[m.motivo as MotivoPerda] ?? m.motivo}: ${m.qtd}`)
                  .join(' · ')
              : 'Nenhuma perda no mês'
          }
        />
      </section>
      <PainelRenovacoes
        linhas={linhas}
        visao={texto(p.visao) === 'lista' ? 'lista' : 'quadro'}
        mes={mes}
        seguradoras={opcoes.seguradoras}
        ramos={opcoes.ramos}
        corretores={opcoes.corretores}
      />
      {ehAdmin && (
        <div className="flex justify-end">
          <BotaoRodarRotina />
        </div>
      )}
    </div>
  )
}

export default function PaginaRenovacoes({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Renovações"
        descricao="O que vence, em que etapa está, quem cuida e o histórico de cada renovação."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
