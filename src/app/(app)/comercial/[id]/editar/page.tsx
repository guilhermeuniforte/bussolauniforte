import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { FormularioOportunidade } from '@/features/comercial/componentes/formulario-oportunidade'
import { carregarOportunidade, opcoesComercial } from '@/features/comercial/dados'

export const metadata: Metadata = { title: 'Editar oportunidade' }

type Props = { params: Promise<{ id: string }> }

async function Conteudo({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, perfil } = await contextoClientes()
  const [o, opcoes] = await Promise.all([
    carregarOportunidade(supabase, id),
    opcoesComercial(supabase),
  ])
  if (!o) notFound()
  return (
    <FormularioOportunidade
      id={id}
      inicial={{
        cliente_id: o.cliente_id,
        cliente_nome: o.clientes?.nome ?? '',
        corretor_id: o.corretor_id,
        corretor2_id: o.corretor2_id,
        corretor3_id: o.corretor3_id,
        ramo_id: o.ramo_id,
        tipo: o.tipo,
        titulo: o.titulo,
        valor_estimado: o.valor_estimado,
        data_prevista: o.data_prevista,
        proximo_contato: o.proximo_contato,
        origem: o.origem,
        observacoes: o.observacoes,
      }}
      corretores={opcoes.corretores}
      ramos={opcoes.ramos}
      usuarioId={perfil.id}
    />
  )
}

export default function PaginaEditarOportunidade({ params }: Props) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Suspense fallback={<CarregandoLista />}>
        <Voltar params={params} />
      </Suspense>
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  )
}

async function Voltar({ params }: Props) {
  const { id } = await params
  return <CabecalhoPagina titulo="Editar oportunidade" voltarPara={`/comercial/${id}`} />
}
