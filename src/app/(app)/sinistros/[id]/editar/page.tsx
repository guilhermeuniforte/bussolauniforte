import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { apolicesParaSinistro } from '@/features/sinistros/acoes'
import { FormularioSinistro } from '@/features/sinistros/componentes/formulario-sinistro'
import { carregarSinistro, listarTiposSinistro } from '@/features/sinistros/dados'

export const metadata: Metadata = { title: 'Editar sinistro' }

type Props = { params: Promise<{ id: string }> }

async function Conteudo({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, perfil } = await contextoClientes()
  const s = await carregarSinistro(supabase, id)
  if (!s) notFound()
  const [tipos, corretores, apolices] = await Promise.all([
    listarTiposSinistro(supabase),
    listarCorretores(supabase),
    apolicesParaSinistro(s.cliente_id),
  ])
  const {
    clientes,
    apolices: _a,
    tipos_sinistro: _t,
    responsavel: _r,
    itens_apolice: _i,
    ...dados
  } = s
  void _a
  void _t
  void _r
  void _i
  return (
    <>
      <CabecalhoPagina titulo="Editar sinistro" voltarPara={`/sinistros/${id}`} />
      <FormularioSinistro
        id={id}
        inicial={{ ...dados, cliente_nome: clientes?.nome ?? '' }}
        apolicesIniciais={apolices}
        tipos={tipos.filter((t) => t.ativo || t.id === s.tipo_sinistro_id)}
        corretores={corretores}
        usuarioId={perfil.id}
      />
    </>
  )
}

export default function PaginaEditarSinistro({ params }: Props) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  )
}
