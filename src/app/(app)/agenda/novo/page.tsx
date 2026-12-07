import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import {
  FormularioCompromisso,
  type ValoresCompromisso,
} from '@/features/agenda/componentes/formulario-compromisso'
import { hojeIso } from '@/features/agenda/esquemas'

export const metadata: Metadata = { title: 'Novo compromisso' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase, perfil } = await contextoClientes()
  const pessoas = await listarCorretores(supabase)
  const inicial: ValoresCompromisso = {
    data: typeof p.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.data) ? p.data : hojeIso(),
  }
  const clienteId = uuid(p.cliente)
  if (clienteId) {
    const { data } = await supabase
      .from('clientes')
      .select('id, nome')
      .eq('id', clienteId)
      .maybeSingle()
    if (data) {
      inicial.cliente_id = data.id
      inicial.cliente_nome = data.nome
      inicial.tipo = 'visita'
    }
  }
  const oportunidade = uuid(p.oportunidade)
  if (oportunidade) inicial.oportunidade_id = oportunidade
  return (
    <FormularioCompromisso id={null} inicial={inicial} pessoas={pessoas} usuarioId={perfil.id} />
  )
}

export default function PaginaNovoCompromisso({ searchParams }: { searchParams: Params }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <CabecalhoPagina titulo="Novo compromisso" voltarPara="/agenda" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
