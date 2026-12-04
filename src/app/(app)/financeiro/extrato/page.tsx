import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { ExtratoCorretor } from '@/features/financeiro/componentes/extrato-corretor'
import { FiltrosFinanceiro } from '@/features/financeiro/componentes/filtros-financeiro'
import { mesDoFiltro, type Params } from '@/features/financeiro/dados'
import { mesParaData } from '@/features/renovacoes/esquemas'

export const metadata: Metadata = { title: 'Extrato por corretor' }

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const mes = mesDoFiltro(p.mes, true)
  const corretor =
    typeof p.corretor === 'string' && z.uuid().safeParse(p.corretor).success ? p.corretor : null
  const { supabase } = await contextoClientes()
  const [{ data }, corretores] = await Promise.all([
    supabase.rpc('extrato_corretor', {
      ...(mes ? { p_mes: mesParaData(mes)! } : {}),
      ...(corretor ? { p_corretor: corretor } : {}),
    }),
    supabase.from('perfis').select('id, nome').order('nome'),
  ])
  return (
    <div className="space-y-4">
      <FiltrosFinanceiro
        mes={mes}
        permitirTodos
        filtros={[
          {
            chave: 'corretor',
            rotulo: 'Corretor',
            opcoes: (corretores.data ?? []).map((c) => ({ valor: c.id, rotulo: c.nome })),
          },
        ]}
      />
      <p className="text-muted-foreground text-sm">
        Parte de cada corretor nas comissões (sem a parte da Uniforte). Estornos aparecem negativos.
      </p>
      <ExtratoCorretor linhas={data ?? []} />
    </div>
  )
}

export default function PaginaExtrato({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  )
}
