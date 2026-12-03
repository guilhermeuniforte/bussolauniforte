import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaParceiros } from '@/features/cadastros/componentes/parceiros'
import { contextoCadastros } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Parceiros' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const { data } = await supabase.from('parceiros').select('*').order('nome')
  return <ListaParceiros parceiros={data ?? []} podeEditar={podeEditar} />
}

export default function PaginaParceiros() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
