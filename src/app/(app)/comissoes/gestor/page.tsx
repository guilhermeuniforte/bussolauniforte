import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { ComissoesSac } from '@/features/sac/componentes/comissoes-sac'
import { hojeSP } from '@/lib/periodo'

export const metadata: Metadata = { title: 'Comissões de gestor' }

type Params = Promise<Record<string, string | string[] | undefined>>

async function Conteudo({ searchParams }: { searchParams: Params }) {
  await obterUsuarioAtual()
  const p = await searchParams
  const mes = typeof p.mes === 'string' && /^\d{4}-\d{2}$/.test(p.mes) ? p.mes : null
  const corretor =
    typeof p.corretor === 'string' && z.uuid().safeParse(p.corretor).success ? p.corretor : null
  return <ComissoesSac gestor={true} mes={mes} corretor={corretor} hoje={hojeSP()} />
}

export default function Pagina({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Comissões de gestor"
        descricao="Comissões do Francisco como gestor, vindas do SAC. Ficam separadas das comissões dele como corretor."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
