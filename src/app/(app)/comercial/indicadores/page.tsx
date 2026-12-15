import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { FiltroCorretor } from '@/features/comercial/componentes/filtro-corretor'
import {
  IndicadoresComercial,
  type DadosIndicadores,
} from '@/features/comercial/componentes/indicadores'
import { NavegacaoComercial } from '@/features/comercial/componentes/navegacao-comercial'
import { intervaloPeriodo, PERIODOS } from '@/features/comercial/periodo'

export const metadata: Metadata = { title: 'Indicadores · Prospecções' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase } = await contextoClientes()
  const { inicio, fim } = intervaloPeriodo(typeof p.periodo === 'string' ? p.periodo : undefined)
  const [ind, corretores] = await Promise.all([
    supabase.rpc('indicadores_comercial', {
      p_inicio: inicio,
      p_fim: fim,
      p_corretor: uuid(p.corretor) ?? undefined,
    }),
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
  ])
  return (
    <div className="space-y-4">
      <FiltroCorretor corretores={corretores.data ?? []} periodos={[...PERIODOS]} />
      {ind.data ? (
        <IndicadoresComercial d={ind.data as unknown as DadosIndicadores} />
      ) : (
        <p className="text-status-erro text-sm">Não foi possível carregar os indicadores.</p>
      )}
    </div>
  )
}

export default function PaginaIndicadoresComercial({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Prospecções"
        descricao="Conversão, prêmio ganho e motivos de perda das oportunidades criadas no período."
      />
      <NavegacaoComercial />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
