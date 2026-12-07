import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { ConfiguracaoSinistros } from '@/features/sinistros/componentes/configuracao-sinistros'
import { NavegacaoSinistros } from '@/features/sinistros/componentes/navegacao-sinistros'
import { listarTiposSinistro, modelosChecklist } from '@/features/sinistros/dados'

export const metadata: Metadata = { title: 'Tipos e checklist · Sinistros' }

async function Conteudo() {
  const { supabase, ehAdmin } = await contextoClientes()
  const [tipos, itens, ramos] = await Promise.all([
    listarTiposSinistro(supabase),
    modelosChecklist(supabase),
    supabase.from('ramos').select('id, nome').order('nome'),
  ])
  return (
    <ConfiguracaoSinistros tipos={tipos} itens={itens} ramos={ramos.data ?? []} ehAdmin={ehAdmin} />
  )
}

export default function PaginaConfiguracaoSinistros() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Sinistros"
        descricao="Tipos de sinistro e os documentos que cada um pede."
      />
      <NavegacaoSinistros />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
