import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import {
  FormularioApolice,
  type ValoresIniciaisApolice,
} from '@/features/apolices/componentes/formulario-apolice'
import { idUniforte, valoresDaOportunidade, valoresDaRenovacao } from '@/features/apolices/carregar'
import { carregarOpcoes } from '@/features/apolices/dados'
import { contextoClientes } from '@/features/clientes/dados'

export const metadata: Metadata = { title: 'Nova apólice' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase, perfil } = await contextoClientes()
  const renovar = uuid(p.renovar)
  const oportunidade = uuid(p.oportunidade)
  const clienteId = uuid(p.cliente)
  const [opcoes, uniforte] = await Promise.all([carregarOpcoes(supabase), idUniforte(supabase)])

  let inicial: ValoresIniciaisApolice = {}
  let responsavel: string | null = null
  if (renovar) inicial = (await valoresDaRenovacao(supabase, renovar)) ?? {}
  else if (oportunidade) inicial = (await valoresDaOportunidade(supabase, oportunidade)) ?? {}
  else if (clienteId) {
    const { data } = await supabase
      .from('clientes')
      .select('id, nome, corretor_responsavel_id')
      .eq('id', clienteId)
      .maybeSingle()
    if (data) {
      inicial = { cliente_id: data.id, cliente_nome: data.nome }
      responsavel = data.corretor_responsavel_id
    }
  }
  return (
    <div className="space-y-4">
      {renovar && inicial.apolice_anterior_id && (
        <Alert tom="info">
          Renovação: os dados da apólice anterior já vêm preenchidos. Confira a seguradora, informe
          os valores novos e salve.
        </Alert>
      )}
      {oportunidade && inicial.oportunidade_id && (
        <Alert tom="info">
          Oportunidade ganha: cliente, ramo e a cotação escolhida já vêm preenchidos. Ao salvar, a
          oportunidade fica ligada a esta apólice.
        </Alert>
      )}
      <FormularioApolice
        inicial={inicial}
        opcoes={opcoes}
        usuarioId={perfil.id}
        responsavelId={responsavel}
        uniforteId={uniforte}
      />
    </div>
  )
}

export default function PaginaNovaApolice({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Nova apólice" voltarPara="/apolices" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
