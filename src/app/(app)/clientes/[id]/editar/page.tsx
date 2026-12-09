import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { FormularioCliente } from '@/features/clientes/componentes/formulario-cliente'
import {
  contextoClientes,
  corretoresDoCliente,
  listarCorretores,
  listarEquipe,
} from '@/features/clientes/dados'

export const metadata: Metadata = { title: 'Editar cliente' }

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, perfil, ehAdmin } = await contextoClientes()
  const [{ data: cliente }, corretores, ligados] = await Promise.all([
    supabase.from('clientes').select('*').eq('id', id).maybeSingle(),
    listarCorretores(supabase),
    corretoresDoCliente(supabase, id),
  ])
  if (!cliente) notFound()
  const idsLigados = ligados.map((c) => c.id)
  const equipe = await listarEquipe(supabase, idsLigados)
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo={`Editar ${cliente.nome}`} voltarPara={`/clientes/${id}`} />
      <FormularioCliente
        cliente={cliente}
        corretores={corretores}
        usuarioId={perfil.id}
        ehAdmin={ehAdmin}
        equipe={equipe}
        corretoresDoCliente={idsLigados}
      />
    </div>
  )
}

export default function PaginaEditarCliente({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo params={params} />
    </Suspense>
  )
}
