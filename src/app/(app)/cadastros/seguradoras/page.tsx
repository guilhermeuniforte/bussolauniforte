import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaSeguradoras } from '@/features/cadastros/componentes/seguradoras'
import { contextoCadastros } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Seguradoras' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const { data } = await supabase
    .from('seguradoras')
    .select('*, contatos_seguradora(count)')
    .order('nome')
  const seguradoras = (data ?? []).map(({ contatos_seguradora, ...s }) => ({
    ...s,
    contatos: (contatos_seguradora as unknown as { count: number }[])[0]?.count ?? 0,
  }))
  return <ListaSeguradoras seguradoras={seguradoras} podeEditar={podeEditar} />
}

export default function PaginaSeguradoras() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
