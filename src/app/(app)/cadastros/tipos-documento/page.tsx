import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaTiposDocumento } from '@/features/cadastros/componentes/tipos-documento'
import { contextoCadastros } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Tipos de documento' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const { data } = await supabase.from('tipos_documento').select('*').order('ordem').order('nome')
  return <ListaTiposDocumento tipos={data ?? []} podeEditar={podeEditar} />
}

export default function PaginaTiposDocumento() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
