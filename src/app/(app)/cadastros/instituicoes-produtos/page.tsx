import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { CadastrosCredito } from '@/features/credito/componentes/cadastros-credito'
import { listarInstituicoes, listarProdutosFinanceiros } from '@/features/credito/dados'

export const metadata: Metadata = { title: 'Instituições e produtos · Cadastros' }

async function Conteudo() {
  const { supabase, ehAdmin } = await contextoClientes()
  const [instituicoes, produtos] = await Promise.all([
    listarInstituicoes(supabase),
    listarProdutosFinanceiros(supabase),
  ])
  return (
    <CadastrosCredito
      instituicoes={instituicoes}
      produtos={produtos.filter((p) => p.modalidade === 'consorcio')}
      ehAdmin={ehAdmin}
    />
  )
}

/** Administradoras de consórcio e os produtos de cada uma, com a regra de comissão. */
export default function PaginaInstituicoesProdutos() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
