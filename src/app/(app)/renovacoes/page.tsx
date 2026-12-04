import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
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

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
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
        descricao="O que vence, em que etapa está e quem cuida. Atualizado todo dia às 7h."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
