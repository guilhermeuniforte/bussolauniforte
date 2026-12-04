import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { Cotacoes } from '@/features/comercial/componentes/cotacoes'
import { listarCotacoes, opcoesComercial } from '@/features/comercial/dados'
import { listarTipos } from '@/features/documentos/dados'
import { FichaRenovacao } from '@/features/renovacoes/componentes/ficha-renovacao'

export const metadata: Metadata = { title: 'Renovação' }

type Props = { params: Promise<{ id: string }> }

function diasAte(data: string) {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  )
  return Math.round((Date.parse(data) - Date.parse(hoje)) / 86_400_000)
}

async function Conteudo({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase } = await contextoClientes()
  const [{ data: r }, corretores, cotacoes, opcoes, tipos] = await Promise.all([
    supabase
      .from('renovacoes')
      .select(
        'id, etapa, motivo_perda, observacoes, data_vencimento, concluida_em, criada_pela_rotina, nova_apolice_id, apolices!renovacoes_apolice_id_fkey(id, numero_apolice, numero_proposta, premio_total, comissao_total, cliente_id, clientes(nome), seguradoras(nome), ramos(nome)), renovacao_responsaveis(perfis(id, nome))',
      )
      .eq('id', id)
      .maybeSingle(),
    listarCorretores(supabase),
    listarCotacoes(supabase, { renovacao: id }),
    opcoesComercial(supabase),
    listarTipos(supabase),
  ])
  if (!r || !r.apolices) notFound()
  const a = r.apolices
  let nova: { id: string; numero: string | null } | null = null
  if (r.nova_apolice_id) {
    const { data } = await supabase
      .from('apolices')
      .select('id, numero_apolice, numero_proposta')
      .eq('id', r.nova_apolice_id)
      .maybeSingle()
    if (data) nova = { id: data.id, numero: data.numero_apolice ?? data.numero_proposta }
  }
  return (
    <div className="space-y-6">
      <FichaRenovacao
        corretores={corretores}
        r={{
          id: r.id,
          etapa: r.etapa,
          motivo_perda: r.motivo_perda,
          observacoes: r.observacoes,
          data_vencimento: r.data_vencimento,
          dias: diasAte(r.data_vencimento),
          concluida_em: r.concluida_em,
          criada_pela_rotina: r.criada_pela_rotina,
          apolice: {
            id: a.id,
            numero: a.numero_apolice ?? a.numero_proposta,
            seguradora: a.seguradoras?.nome ?? '',
            ramo: a.ramos?.nome ?? '',
            premio_total: a.premio_total,
            comissao_total: a.comissao_total,
            cliente_id: a.cliente_id,
            cliente_nome: a.clientes?.nome ?? '',
          },
          nova_apolice: nova,
          responsaveis: r.renovacao_responsaveis
            .map((x) => x.perfis)
            .filter((p): p is { id: string; nome: string } => !!p)
            .sort((x, y) => x.nome.localeCompare(y.nome)),
        }}
      />
      <Cotacoes
        cotacoes={cotacoes}
        alvo={{ renovacao: id }}
        clienteId={a.cliente_id}
        seguradoras={opcoes.seguradoras}
        produtos={opcoes.produtos}
        tiposDocumento={tipos}
      />
    </div>
  )
}

export default function PaginaRenovacao({ params }: Props) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Renovação" voltarPara="/renovacoes" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  )
}
