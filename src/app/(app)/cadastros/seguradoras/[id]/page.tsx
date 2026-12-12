import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { DetalheSeguradora } from '@/features/cadastros/componentes/seguradoras'
import { contextoCadastros } from '@/features/cadastros/dados'
import { telefonesDaSeguradora } from '@/features/telefones/dados'

export const metadata: Metadata = { title: 'Seguradora' }

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, podeEditar } = await contextoCadastros()
  const [{ data: seguradora }, { data: contatos }, telefones] = await Promise.all([
    supabase.from('seguradoras').select('*').eq('id', id).maybeSingle(),
    supabase.from('contatos_seguradora').select('*').eq('seguradora_id', id).order('nome'),
    telefonesDaSeguradora(supabase, id),
  ])
  if (!seguradora) notFound()
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo={seguradora.nome} voltarPara="/cadastros/seguradoras" />
      <DetalheSeguradora
        seguradora={seguradora}
        contatos={contatos ?? []}
        telefones={telefones}
        podeEditar={podeEditar}
      />
    </div>
  )
}

export default function PaginaSeguradora({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo params={params} />
    </Suspense>
  )
}
