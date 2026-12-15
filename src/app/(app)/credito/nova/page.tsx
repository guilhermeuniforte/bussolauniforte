import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import {
  FormularioOperacao,
  type ValoresOperacao,
} from '@/features/credito/componentes/formulario-operacao'
import { opcoesOperacao } from '@/features/credito/opcoes'

export const metadata: Metadata = { title: 'Nova operação' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase, perfil } = await contextoClientes()
  const { produtos, corretores } = await opcoesOperacao(supabase)
  if (!produtos.length)
    return (
      <Alert tom="info">
        Cadastre primeiro uma instituição e um produto em{' '}
        <Link href="/cadastros/instituicoes-produtos" className="font-medium underline">
          Instituições e produtos
        </Link>
        .
      </Alert>
    )
  const inicial: ValoresOperacao = {}
  let bens: { id: string; descricao: string; tipo: string }[] = []
  const clienteId = uuid(p.cliente)
  if (clienteId) {
    const [{ data: c }, { data: b }] = await Promise.all([
      supabase
        .from('clientes')
        .select('id, nome, corretor_responsavel_id')
        .eq('id', clienteId)
        .maybeSingle(),
      supabase
        .from('bens')
        .select('id, descricao, tipo')
        .eq('cliente_id', clienteId)
        .in('tipo', ['imovel', 'veiculo', 'equipamento']),
    ])
    if (c) {
      inicial.cliente_id = c.id
      inicial.cliente_nome = c.nome
      if (c.corretor_responsavel_id && corretores.some((x) => x.id === c.corretor_responsavel_id))
        inicial.corretores = [{ corretor_id: c.corretor_responsavel_id, percentual: 60 }]
    }
    bens = b ?? []
  }
  return (
    <FormularioOperacao
      id={null}
      inicial={inicial}
      produtos={produtos}
      corretores={corretores}
      usuarioId={perfil.id}
      bensIniciais={bens}
    />
  )
}

export default function PaginaNovaOperacao({ searchParams }: { searchParams: Params }) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <CabecalhoPagina titulo="Nova operação" voltarPara="/credito" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
