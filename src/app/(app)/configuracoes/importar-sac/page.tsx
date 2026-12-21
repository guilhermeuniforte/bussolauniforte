import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { exigirAdmin } from '@/features/auth/sessao'
import { ReceptorSac } from '@/features/importacao-sac/componentes/receptor-sac'
import { dadosReceptorSac } from '@/features/importacao-sac/dados'

export const metadata: Metadata = { title: 'Anexos do SAC' }

async function Receptor() {
  await exigirAdmin()
  const dados = await dadosReceptorSac()
  return <ReceptorSac {...dados} />
}

export default function PaginaImportarSac() {
  return (
    <div className="max-w-5xl space-y-6">
      <CabecalhoPagina
        titulo="Anexos do SAC"
        descricao="Recebe os anexos das apólices baixados do SacWeb e anexa cada um na apólice da Bússola."
      />
      <Suspense fallback={<CarregandoLista linhas={3} />}>
        <Receptor />
      </Suspense>
    </div>
  )
}
