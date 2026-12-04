import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import {
  FormularioOportunidade,
  type ValoresOportunidade,
} from '@/features/comercial/componentes/formulario-oportunidade'
import { opcoesComercial } from '@/features/comercial/dados'

export const metadata: Metadata = { title: 'Nova oportunidade' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase, perfil } = await contextoClientes()
  const opcoes = await opcoesComercial(supabase)
  const inicial: ValoresOportunidade = {}
  const clienteId = uuid(p.cliente)
  if (clienteId) {
    const { data } = await supabase
      .from('clientes')
      .select('id, nome, corretor_responsavel_id')
      .eq('id', clienteId)
      .maybeSingle()
    if (data) {
      inicial.cliente_id = data.id
      inicial.cliente_nome = data.nome
      inicial.origem = 'carteira'
      if (data.corretor_responsavel_id) inicial.corretor_id = data.corretor_responsavel_id
    }
  }
  const ramo = uuid(p.ramo)
  if (ramo) inicial.ramo_id = ramo
  if (p.tipo === 'endosso' || p.tipo === 'venda_cruzada') inicial.tipo = p.tipo
  return (
    <FormularioOportunidade
      id={null}
      inicial={inicial}
      corretores={opcoes.corretores}
      ramos={opcoes.ramos}
      usuarioId={perfil.id}
    />
  )
}

export default function PaginaNovaOportunidade({ searchParams }: { searchParams: Params }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <CabecalhoPagina titulo="Nova oportunidade" voltarPara="/comercial" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
