import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaProdutos } from '@/features/cadastros/componentes/produtos'
import { contextoCadastros, opcoesRamos, opcoesSeguradoras } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Produtos' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const [{ data }, seguradoras, ramos] = await Promise.all([
    supabase.from('produtos').select('*, seguradoras(nome), ramos(nome)'),
    opcoesSeguradoras(supabase),
    opcoesRamos(supabase),
  ])
  const produtos = (data ?? [])
    .map(({ seguradoras: s, ramos: r, ...p }) => ({
      ...p,
      seguradora: s?.nome ?? '',
      ramo: r?.nome ?? '',
    }))
    .sort(
      (a, b) =>
        a.seguradora.localeCompare(b.seguradora, 'pt-BR') || a.ramo.localeCompare(b.ramo, 'pt-BR'),
    )
  return (
    <ListaProdutos
      produtos={produtos}
      seguradoras={seguradoras}
      ramos={ramos}
      podeEditar={podeEditar}
    />
  )
}

export default function PaginaProdutos() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
