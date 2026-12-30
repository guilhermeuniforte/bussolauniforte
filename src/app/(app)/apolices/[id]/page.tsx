import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'

import { Badge } from '@/components/ui/badge'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista, EstadoVazio } from '@/components/padroes/estados'
import { LinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import { AcoesApolice } from '@/features/apolices/componentes/acoes-apolice'
import { EndossosApolice } from '@/features/apolices/componentes/endossos-apolice'
import { ItensCoberturas } from '@/features/apolices/componentes/itens-coberturas'
import { ResumoApolice } from '@/features/apolices/componentes/resumo-apolice'
import {
  calcularSituacao,
  SITUACOES_APOLICE,
  TIPOS_ENDOSSO,
  TOM_SITUACAO,
  type TipoEndosso,
} from '@/features/apolices/esquemas'
import { AbasFicha } from '@/features/clientes/componentes/abas-ficha'
import { SacApolice } from '@/features/sac/componentes/sac-apolice'
import { AvisoSalvo } from '@/features/clientes/componentes/aviso-salvo'
import { contextoClientes } from '@/features/clientes/dados'
import { EnvioDocumentos } from '@/features/documentos/componentes/envio-documentos'
import { ListaDocumentos } from '@/features/documentos/componentes/lista-documentos'
import { documentosDaApolice, listarTipos } from '@/features/documentos/dados'
import { Card } from '@/components/ui/card'
import { TelefonesCompactos } from '@/features/telefones/componentes/telefones'
import { telefonesDaSeguradora, telefonesDaUniforte } from '@/features/telefones/dados'

export const metadata: Metadata = { title: 'Apólice' }

const OBJETO: Record<string, string> = {
  apolices: 'Apólice',
  apolice_corretores: 'Divisão da comissão',
  endossos: 'Endosso',
  itens_apolice: 'Item',
  coberturas: 'Cobertura',
}
const VERBO: Record<string, string> = {
  insert: 'incluído(a)',
  update: 'alterado(a)',
  delete: 'excluído(a)',
}

async function Detalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, ehAdmin } = await contextoClientes()

  const { data: a } = await supabase
    .from('apolices')
    .select(
      '*, clientes(nome), seguradoras(nome), ramos(nome, grupo), produtos(nome), parceiros(nome), apolice_corretores(corretor_id, percentual, perfis(nome))',
    )
    .eq('id', id)
    .maybeSingle()
  if (!a) notFound()

  const [
    itens,
    coberturas,
    endossos,
    bens,
    documentos,
    tipos,
    historico,
    renovacao,
    anterior,
    telefonesSeguradora,
    telefonesUniforte,
    sacComissoes,
    sacDocumentos,
  ] = await Promise.all([
    supabase.from('itens_apolice').select('*').eq('apolice_id', id).order('criado_em'),
    supabase.from('coberturas').select('*').eq('apolice_id', id).order('criado_em'),
    supabase
      .from('endossos')
      .select('*')
      .eq('apolice_id', id)
      .order('criado_em', { ascending: false }),
    supabase
      .from('bens')
      .select('id, descricao, tipo, placa, dados')
      .eq('cliente_id', a.cliente_id)
      .eq('ativo', true)
      .order('descricao'),
    documentosDaApolice(supabase, id),
    listarTipos(supabase),
    supabase.rpc('historico_apolice', { p_apolice_id: id }),
    supabase
      .from('apolices')
      .select('id, numero_apolice, numero_proposta')
      .eq('apolice_anterior_id', id)
      .is('cancelada_em', null)
      .limit(1)
      .maybeSingle(),
    a.apolice_anterior_id
      ? supabase
          .from('apolices')
          .select('id, numero_apolice, numero_proposta')
          .eq('id', a.apolice_anterior_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    telefonesDaSeguradora(supabase, a.seguradora_id),
    a.ramos?.grupo === 'transportes'
      ? telefonesDaUniforte(supabase).then((t) => t.atendimento)
      : Promise.resolve([]),
    supabase
      .from('sac_comissoes')
      .select(
        'id, deposito, parcela, endosso_fatura, comissao_recebida, percentual_repasse, valor_liquido, perfis(nome)',
      )
      .eq('apolice_id', id)
      .order('deposito', { ascending: false })
      .limit(300),
    supabase
      .from('sac_documentos')
      .select(
        'id, tipo, numero_endosso, fatura, inicio, premio_liquido, valor_comissao, comissao_recebida',
      )
      .eq('apolice_id', id)
      .order('inicio', { ascending: false })
      .limit(300),
  ])

  const situacao = calcularSituacao(a, !!renovacao.data)
  const numero = (x: { numero_apolice: string | null; numero_proposta: string | null } | null) =>
    x
      ? (x.numero_apolice ?? (x.numero_proposta ? `proposta ${x.numero_proposta}` : 'sem número'))
      : ''
  const corretores = a.apolice_corretores
    .map((c) => ({
      id: c.corretor_id,
      nome: c.perfis?.nome ?? 'Corretor',
      percentual: c.percentual,
    }))
    .sort((x, y) => y.percentual - x.percentual)
  const numeroEndosso = Object.fromEntries(
    (endossos.data ?? []).map((e) => [
      e.id,
      e.numero_endosso
        ? `endosso nº ${e.numero_endosso}`
        : `endosso de ${TIPOS_ENDOSSO[e.tipo as TipoEndosso]?.toLowerCase()}`,
    ]),
  )
  const bensOpcoes = (bens.data ?? []).map((b) => ({
    ...b,
    dados: (b.dados ?? {}) as Record<string, unknown>,
  }))

  return (
    <div className="space-y-6">
      <AvisoSalvo
        novo="Apólice cadastrada. Agora inclua os itens e coberturas."
        editado="Alterações salvas."
      />
      <CabecalhoPagina
        titulo={`${a.ramos?.nome ?? 'Apólice'} · ${a.seguradoras?.nome ?? ''}`}
        descricao={[
          a.clientes?.nome,
          a.numero_apolice
            ? `Apólice ${a.numero_apolice}`
            : a.numero_proposta
              ? `Proposta ${a.numero_proposta}`
              : 'Aguardando emissão',
        ]
          .filter(Boolean)
          .join(' · ')}
        voltarPara="/apolices"
        acoes={
          <AcoesApolice
            id={id}
            ehAdmin={ehAdmin}
            podeRenovar={!renovacao.data && situacao !== 'cancelada' && situacao !== 'proposta'}
          />
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tom={TOM_SITUACAO[situacao]}>{SITUACOES_APOLICE[situacao]}</Badge>
      </div>
      <AbasFicha
        abas={[
          {
            valor: 'resumo',
            rotulo: 'Resumo',
            conteudo: (
              <div className="space-y-4">
                <ResumoApolice
                  apolice={a}
                  cliente={a.clientes?.nome ?? ''}
                  seguradora={a.seguradoras?.nome ?? ''}
                  ramo={a.ramos?.nome ?? ''}
                  produto={a.produtos?.nome ?? null}
                  parceiro={a.parceiros?.nome ?? null}
                  corretores={corretores}
                  anterior={
                    anterior.data ? { id: anterior.data.id, numero: numero(anterior.data) } : null
                  }
                  renovacao={
                    renovacao.data
                      ? { id: renovacao.data.id, numero: numero(renovacao.data) }
                      : null
                  }
                />
                {(telefonesSeguradora.length > 0 || telefonesUniforte.length > 0) && (
                  <Card className="space-y-4 p-5">
                    <TelefonesCompactos
                      titulo={`Assistência ${a.seguradoras?.nome ?? 'da seguradora'}`}
                      telefones={telefonesSeguradora}
                    />
                    <TelefonesCompactos
                      titulo="Sinistro de transporte/carga – Uniforte 24h"
                      telefones={telefonesUniforte}
                    />
                  </Card>
                )}
              </div>
            ),
          },
          {
            valor: 'itens',
            rotulo: 'Itens e coberturas',
            contador: itens.data?.filter((i) => i.ativo).length,
            conteudo: (
              <ItensCoberturas
                apoliceId={id}
                itens={itens.data ?? []}
                coberturas={coberturas.data ?? []}
                bens={bensOpcoes}
                numeroEndosso={numeroEndosso}
              />
            ),
          },
          {
            valor: 'endossos',
            rotulo: 'Endossos',
            contador: endossos.data?.length,
            conteudo: (
              <EndossosApolice
                apoliceId={id}
                endossos={endossos.data ?? []}
                itens={itens.data ?? []}
                coberturas={coberturas.data ?? []}
                bens={bensOpcoes}
              />
            ),
          },
          {
            valor: 'sac',
            rotulo: 'SAC',
            contador: sacComissoes.data?.length || undefined,
            conteudo: (
              <SacApolice
                atualizadaEm={
                  (a as { sac_atualizado_em?: string | null }).sac_atualizado_em ?? null
                }
                documentos={sacDocumentos.data ?? []}
                comissoes={(sacComissoes.data ?? []).map((k) => ({
                  ...k,
                  usuario: (k.perfis as { nome: string } | null)?.nome ?? null,
                }))}
              />
            ),
          },
          {
            valor: 'documentos',
            rotulo: 'Documentos',
            contador: documentos.length,
            conteudo: (
              <div className="space-y-4">
                <EnvioDocumentos clienteId={a.cliente_id} apoliceId={id} tipos={tipos} />
                <ListaDocumentos
                  documentos={documentos}
                  tipos={tipos}
                  ehAdmin={ehAdmin}
                  vazio={{
                    titulo: 'Nenhum documento desta apólice',
                    descricao: 'Envie o PDF da apólice, a proposta, os boletos e os endossos.',
                  }}
                />
              </div>
            ),
          },
          {
            valor: 'historico',
            rotulo: 'Histórico',
            conteudo: (historico.data ?? []).length ? (
              <LinhaDoTempo
                eventos={(historico.data ?? []).map((h, i) => ({
                  id: i,
                  quando: h.criado_em,
                  titulo: `${OBJETO[h.tabela] ?? h.tabela} ${VERBO[h.acao] ?? h.acao}`,
                  descricao: h.campos?.length ? `Campos: ${h.campos.join(', ')}` : undefined,
                  autor: h.autor ?? undefined,
                  tom:
                    h.acao === 'delete' ? 'erro' : h.tabela === 'endossos' ? 'destaque' : 'padrao',
                }))}
              />
            ) : (
              <EstadoVazio titulo="Sem histórico ainda" />
            ),
          },
        ]}
      />
    </div>
  )
}

export default function PaginaApolice({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Detalhe params={params} />
    </Suspense>
  )
}
