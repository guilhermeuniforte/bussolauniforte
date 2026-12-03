import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { FormularioApolice } from '@/features/apolices/componentes/formulario-apolice'
import { idUniforte, valoresDaApolice } from '@/features/apolices/carregar'
import { carregarOpcoes } from '@/features/apolices/dados'
import { contextoClientes } from '@/features/clientes/dados'

export const metadata: Metadata = { title: 'Editar apólice' }

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, perfil } = await contextoClientes()
  const [inicial, opcoes, uniforte] = await Promise.all([
    valoresDaApolice(supabase, id),
    carregarOpcoes(supabase),
    idUniforte(supabase),
  ])
  if (!inicial) notFound()
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo={`Editar apólice ${inicial.numero_apolice ?? inicial.numero_proposta ?? ''}`.trim()}
        voltarPara={`/apolices/${id}`}
      />
      <FormularioApolice
        apoliceId={id}
        inicial={inicial}
        opcoes={opcoes}
        usuarioId={perfil.id}
        uniforteId={uniforte}
      />
    </div>
  )
}

export default function PaginaEditarApolice({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo params={params} />
    </Suspense>
  )
}
