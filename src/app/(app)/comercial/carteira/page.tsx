import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { Carteira } from '@/features/comercial/componentes/carteira'
import { FiltroCorretor } from '@/features/comercial/componentes/filtro-corretor'
import { NavegacaoComercial } from '@/features/comercial/componentes/navegacao-comercial'

export const metadata: Metadata = { title: 'Carteira · Prospecções' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase } = await contextoClientes()
  const corretor = uuid(p.corretor)
  const [sugestoes, regras, ramos, corretores] = await Promise.all([
    supabase.rpc('oportunidades_carteira', { p_corretor: corretor ?? undefined }),
    supabase.from('regras_venda_cruzada').select('*').order('nome'),
    supabase.from('ramos').select('id, nome').order('nome'),
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
  ])
  return (
    <div className="space-y-4">
      <FiltroCorretor corretores={corretores.data ?? []} />
      <Carteira
        sugestoes={sugestoes.data ?? []}
        regras={regras.data ?? []}
        ramos={ramos.data ?? []}
      />
    </div>
  )
}

export default function PaginaCarteira({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Prospecções"
        descricao="Oportunidades na carteira atual: o que cada cliente ainda não tem."
      />
      <NavegacaoComercial />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
