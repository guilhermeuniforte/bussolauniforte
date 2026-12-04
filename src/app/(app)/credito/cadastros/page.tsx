import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { CadastrosCredito } from '@/features/credito/componentes/cadastros-credito'
import { NavegacaoCredito } from '@/features/credito/componentes/navegacao-credito'
import { listarInstituicoes, listarProdutosFinanceiros } from '@/features/credito/dados'

export const metadata: Metadata = { title: 'Instituições e produtos · Crédito e consórcio' }

async function Conteudo() {
  const { supabase, ehAdmin } = await contextoClientes()
  const [instituicoes, produtos] = await Promise.all([
    listarInstituicoes(supabase),
    listarProdutosFinanceiros(supabase),
  ])
  return <CadastrosCredito instituicoes={instituicoes} produtos={produtos} ehAdmin={ehAdmin} />
}

export default function PaginaCadastrosCredito() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Crédito e consórcio"
        descricao="Administradoras, bancos e os produtos de cada um, com a regra de comissão."
      />
      <NavegacaoCredito />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
