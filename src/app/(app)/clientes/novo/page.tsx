import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { FormularioCliente } from '@/features/clientes/componentes/formulario-cliente'
import { contextoClientes, listarCorretores, listarEquipe } from '@/features/clientes/dados'

export const metadata: Metadata = { title: 'Novo cliente' }

async function Conteudo() {
  const { supabase, perfil, ehAdmin } = await contextoClientes()
  const [corretores, equipe] = await Promise.all([
    listarCorretores(supabase),
    listarEquipe(supabase),
  ])
  return (
    <FormularioCliente
      corretores={corretores}
      usuarioId={perfil.id}
      ehAdmin={ehAdmin}
      equipe={equipe}
    />
  )
}

export default function PaginaNovoCliente() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Novo cliente" voltarPara="/clientes" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
