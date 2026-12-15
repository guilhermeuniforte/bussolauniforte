import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { NavegacaoComercial } from '@/features/comercial/componentes/navegacao-comercial'
import { PainelFunil } from '@/features/comercial/componentes/painel-funil'
import { buscarFunil, hojeSP, opcoesComercial } from '@/features/comercial/dados'
import { TIPOS_OPORTUNIDADE } from '@/features/comercial/esquemas'

export const metadata: Metadata = { title: 'Prospecções' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)
const uuid = (v: string | string[] | undefined) =>
  typeof v === 'string' && z.uuid().safeParse(v).success ? v : null

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase } = await contextoClientes()
  const tipo = texto(p.tipo)
  const [linhas, opcoes] = await Promise.all([
    buscarFunil(supabase, {
      corretor: uuid(p.corretor),
      ramo: uuid(p.ramo),
      tipo: tipo && tipo in TIPOS_OPORTUNIDADE ? tipo : null,
      // Renovações ficam só na tela de Renovações (pedido de 15/12/2026).
      incluirRenovacoes: false,
    }),
    opcoesComercial(supabase),
  ])
  return (
    <PainelFunil
      linhas={linhas}
      visao={texto(p.visao) === 'lista' ? 'lista' : 'quadro'}
      corretores={opcoes.corretores}
      ramos={opcoes.ramos}
      hoje={hojeSP()}
    />
  )
}

export default function PaginaComercial({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Prospecções"
        descricao="Funil de vendas: seguros novos, venda cruzada e endossos. As renovações ficam na tela Renovações."
        acoes={
          <Button asChild>
            <Link href="/comercial/nova">
              <Plus aria-hidden /> Nova oportunidade
            </Link>
          </Button>
        }
      />
      <NavegacaoComercial />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
