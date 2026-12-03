import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaRamos } from '@/features/cadastros/componentes/ramos'
import { contextoCadastros } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Ramos' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const { data } = await supabase.from('ramos').select('*').order('nome')
  return <ListaRamos ramos={data ?? []} podeEditar={podeEditar} />
}

export default function PaginaRamos() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
