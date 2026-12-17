import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import type { Metadata } from 'next'
import { z } from 'zod'
import { SituacaoRenovacao } from '@/features/renovacoes/componentes/situacao-renovacao'
import { FinanceiroApolice } from '@/features/financeiro/componentes/financeiro-apolice'
import { formatarData } from '@/lib/formatadores'
import { Badge } from '@/components/ui/badge'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista, EstadoVazio } from '@/components/padroes/estados'
import { LinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import { AcoesApolice } from '@/features/apolices/componentes/acoes-apolice'
import { FaturamentoApolice } from '@/features/apolices/componentes/averbacoes-apolice'
import { linhasDeFaturamento } from '@/features/apolices/faturamento-apolice'
import { parcelaAberta } from '@/features/financeiro/esquemas'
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
import { ListaSinistros } from '@/features/sinistros/componentes/lista-sinistros'
import { buscarSinistros } from '@/features/sinistros/dados'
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
  averbacoes: 'Faturamento',
  parcelas: 'Parcela',
  comissoes: 'Comissão',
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
    averbacoes,
    bens,
    documentos,
    tipos,
    historico,
    renovacao,
    anterior,
    acompanhamento,
    parcelasFin,
    comissoesFin,
    sinistros,
    telefonesSeguradora,
    telefonesUniforte,
    faturasDaApolice,
    parcelasDasFaturas,
  ] = await Promise.all([
    supabase.from('itens_apolice').select('*').eq('apolice_id', id).order('criado_em'),
    supabase.from('coberturas').select('*').eq('apolice_id', id).order('criado_em'),
    supabase
      .from('endossos')
      .select('*')
      .eq('apolice_id', id)
      .order('criado_em', { ascending: false }),
    supabase
      .from('averbacoes')
      .select('*')
      .eq('apolice_id', id)
      .order('competencia', { ascending: false }),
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
    supabase.from('renovacoes').select('id, etapa').eq('apolice_id', id).maybeSingle(),
    supabase.rpc('buscar_parcelas', { p_apolice: id }),
    supabase.rpc('buscar_comissoes', { p_apolice: id }),
    buscarSinistros(supabase, { apolice: id }),
    telefonesDaSeguradora(supabase, a.seguradora_id),
    a.ramos?.grupo === 'transportes'
      ? telefonesDaUniforte(supabase).then((t) => t.atendimento)
      : Promise.resolve([]),
    supabase
      .from('faturas')
      .select(
        'id, competencia, situacao, enviada_em, enviada_por_nome, valor, vencimento_boleto, email_link, divergencia, divergencia_referencia, divergencia_conferida_em',
      )
      .eq('apolice_id', id),
    supabase
      .from('parcelas')
      .select('id, averbacao_id, status, vencimento, valor, data_pagamento')
      .eq('apolice_id', id)
      .not('averbacao_id', 'is', null),
  ])

  const situacao = calcularSituacao(a, !!renovacao.data)
  const linhasFaturamento =
    a.tipo === 'aberta_averbavel'
      ? linhasDeFaturamento({
          inicio: a.inicio_vigencia,
          fim: a.fim_vigencia,
          hoje: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
          percentualApolice: a.percentual_comissao,
          faturas: faturasDaApolice.data ?? [],
          averbacoes: averbacoes.data ?? [],
          parcelas: parcelasDasFaturas.data ?? [],
        })
      : []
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
  const aberta = a.tipo === 'aberta_averbavel'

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
        <SituacaoRenovacao
          apoliceId={id}
          renovacao={acompanhamento.data ?? null}
          podeAcompanhar={!renovacao.data && situacao !== 'cancelada' && situacao !== 'proposta'}
        />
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
          ...(aberta
            ? [
                {
                  valor: 'averbacoes',
                  rotulo: 'Faturamento',
                  contador: linhasFaturamento.filter(
                    (l) => l.situacao === 'enviada' || l.situacao === 'pendente',
                  ).length,
                  conteudo: (
                    <FaturamentoApolice
                      apoliceId={id}
                      linhas={linhasFaturamento}
                      percentualPadrao={a.percentual_comissao}
                    />
                  ),
                },
              ]
            : []),
          {
            valor: 'parcelas',
            rotulo: 'Parcelas e comissões',
            contador: (parcelasFin.data ?? []).filter((p) => parcelaAberta(p.status)).length,
            conteudo: (
              <FinanceiroApolice
                apolice={{
                  id,
                  inicio: formatarData(a.inicio_vigencia),
                  cancelada: !!a.cancelada_em,
                  hoje: new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(
                    new Date(),
                  ),
                }}
                parcelas={parcelasFin.data ?? []}
                comissoes={comissoesFin.data ?? []}
              />
            ),
          },
          {
            valor: 'sinistros',
            rotulo: 'Sinistros',
            contador:
              sinistros.filter((x) => !['indenizado', 'negado', 'encerrado'].includes(x.etapa))
                .length || undefined,
            conteudo: (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Button asChild size="sm">
                    <Link href={`/sinistros/novo?apolice=${id}`}>Registrar sinistro</Link>
                  </Button>
                </div>
                <ListaSinistros
                  linhas={sinistros}
                  mostrarCliente={false}
                  vazio={
                    <EstadoVazio
                      titulo="Nenhum sinistro nesta apólice"
                      descricao="Registre aqui quando o cliente comunicar uma ocorrência."
                    />
                  }
                />
              </div>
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
