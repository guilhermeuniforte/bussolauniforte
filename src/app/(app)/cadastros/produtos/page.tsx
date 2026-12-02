import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaProdutos } from '@/features/cadastros/componentes/produtos'
import {
  contextoCadastros,
  listarProdutos,
  opcoesRamos,
  opcoesSeguradoras,
} from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Produtos' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const [produtos, seguradoras, ramos] = await Promise.all([
    listarProdutos(supabase),
    opcoesSeguradoras(supabase),
    opcoesRamos(supabase),
  ])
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
