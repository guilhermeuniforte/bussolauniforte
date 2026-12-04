import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { FormularioOperacao } from '@/features/credito/componentes/formulario-operacao'
import { carregarOperacao } from '@/features/credito/dados'
import { opcoesOperacao } from '@/features/credito/opcoes'

export const metadata: Metadata = { title: 'Editar operação' }

type Props = { params: Promise<{ id: string }> }

async function Conteudo({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, perfil } = await contextoClientes()
  const o = await carregarOperacao(supabase, id)
  if (!o) notFound()
  const [{ produtos, corretores }, { data: bens }] = await Promise.all([
    opcoesOperacao(supabase, o.produto_id),
    supabase
      .from('bens')
      .select('id, descricao, tipo')
      .eq('cliente_id', o.cliente_id)
      .in('tipo', ['imovel', 'veiculo', 'equipamento']),
  ])
  const { clientes, produtos_financeiros, bens: _b, operacao_corretores, ...dados } = o
  void produtos_financeiros
  void _b
  return (
    <>
      <CabecalhoPagina titulo="Editar operação" voltarPara={`/credito/${id}`} />
      <FormularioOperacao
        id={id}
        inicial={{
          ...dados,
          cliente_nome: clientes?.nome ?? '',
          corretores: operacao_corretores.map((c) => ({
            corretor_id: c.corretor_id,
            percentual: c.percentual,
          })),
        }}
        produtos={produtos}
        corretores={corretores}
        usuarioId={perfil.id}
        bensIniciais={bens ?? []}
      />
    </>
  )
}

export default function PaginaEditarOperacao({ params }: Props) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  )
}
