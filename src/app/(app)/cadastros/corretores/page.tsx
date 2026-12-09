import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaCorretores } from '@/features/cadastros/componentes/corretores'
import { contextoCadastros } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Corretores' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const { data } = await supabase
    .from('corretores')
    .select('*, perfis(nome), cliente_corretores(count)')
    .order('nome')
  const corretores = (data ?? []).map(({ perfis, cliente_corretores, ...c }) => ({
    ...c,
    usuario: perfis?.nome ?? null,
    clientes: cliente_corretores?.[0]?.count ?? 0,
  }))
  return <ListaCorretores corretores={corretores} podeEditar={podeEditar} />
}

export default function PaginaCorretores() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
