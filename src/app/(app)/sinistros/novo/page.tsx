import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { apolicesParaSinistro } from '@/features/sinistros/acoes'
import {
  FormularioSinistro,
  type ValoresSinistro,
} from '@/features/sinistros/componentes/formulario-sinistro'
import { listarTiposSinistro } from '@/features/sinistros/dados'

export const metadata: Metadata = { title: 'Registrar sinistro' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase, perfil } = await contextoClientes()
  const [tipos, corretores] = await Promise.all([
    listarTiposSinistro(supabase, true),
    listarCorretores(supabase),
  ])
  const inicial: ValoresSinistro = {}
  let clienteId = uuid(p.cliente)
  const apoliceId = uuid(p.apolice)
  if (apoliceId) {
    const { data } = await supabase
      .from('apolices')
      .select('id, cliente_id')
      .eq('id', apoliceId)
      .maybeSingle()
    if (data) {
      clienteId = data.cliente_id
      inicial.apolice_id = data.id
    }
  }
  let apolices: Awaited<ReturnType<typeof apolicesParaSinistro>> = []
  if (clienteId) {
    const { data: c } = await supabase
      .from('clientes')
      .select('id, nome, corretor_responsavel_id')
      .eq('id', clienteId)
      .maybeSingle()
    if (c) {
      inicial.cliente_id = c.id
      inicial.cliente_nome = c.nome
      if (c.corretor_responsavel_id && corretores.some((x) => x.id === c.corretor_responsavel_id))
        inicial.responsavel_id = c.corretor_responsavel_id
      apolices = await apolicesParaSinistro(c.id)
    }
  }
  return (
    <FormularioSinistro
      id={null}
      inicial={inicial}
      apolicesIniciais={apolices}
      tipos={tipos}
      corretores={corretores}
      usuarioId={perfil.id}
    />
  )
}

export default function PaginaNovoSinistro({ searchParams }: { searchParams: Params }) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <CabecalhoPagina titulo="Registrar sinistro" voltarPara="/sinistros" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
