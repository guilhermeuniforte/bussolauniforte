import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { Pencil } from 'lucide-react'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { EnvioDocumentos } from '@/features/documentos/componentes/envio-documentos'
import { listarTipos } from '@/features/documentos/dados'
import {
  AndamentosSinistro,
  ChecklistSinistro,
  ControlesSinistro,
  DocumentosAnexos,
} from '@/features/sinistros/componentes/ficha-sinistro'
import { carregarSinistro, detalhesSinistro } from '@/features/sinistros/dados'
import {
  ETAPAS_SINISTRO,
  TOM_ETAPA_SINISTRO,
  type EtapaSinistro,
} from '@/features/sinistros/esquemas'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { TelefonesCompactos } from '@/features/telefones/componentes/telefones'
import { telefonesDaSeguradora, telefonesDaUniforte } from '@/features/telefones/dados'

export const metadata: Metadata = { title: 'Sinistro' }

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}

const moeda = (v: number | null) => (v === null ? '—' : formatarMoeda(v))

async function Conteudo({ params, searchParams }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const sp = await searchParams
  const { supabase } = await contextoClientes()
  const [s, det, tipos] = await Promise.all([
    carregarSinistro(supabase, id),
    detalhesSinistro(supabase, id),
    listarTipos(supabase),
    // LGPD: abrir o sinistro fica registrado na auditoria.
    supabase.rpc('registrar_acesso', {
      acao: 'visualizacao_sensivel',
      tabela: 'sinistros',
      registro_id: id,
    }),
  ])
  if (!s) notFound()
  const etapa = s.etapa as EtapaSinistro
  const a = s.apolices
  // Telefones para o aviso: assistência da seguradora e, em transporte, o 0800 da Uniforte.
  const [telefonesSeguradora, telefonesUniforte] = await Promise.all([
    a?.seguradora_id ? telefonesDaSeguradora(supabase, a.seguradora_id) : Promise.resolve([]),
    a?.ramos?.grupo === 'transportes'
      ? telefonesDaUniforte(supabase).then((t) => t.atendimento)
      : Promise.resolve([]),
  ])
  const tiposDoc = (() => {
    const aviso = tipos.find((t) => t.nome === 'Aviso de sinistro')
    return aviso ? [aviso, ...tipos.filter((t) => t !== aviso)] : tipos
  })()

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo={s.clientes?.nome ?? 'Sinistro'}
        descricao={[
          s.tipos_sinistro?.nome,
          s.numero_sinistro ? `nº ${s.numero_sinistro}` : null,
          `ocorrido em ${formatarData(s.data_ocorrencia)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
        voltarPara="/sinistros"
        acoes={
          <Button asChild variant="contorno">
            <Link href={`/sinistros/${id}/editar`}>
              <Pencil aria-hidden /> Editar
            </Link>
          </Button>
        }
      />
      {sp.salvo === 'novo' && (
        <Alert tom="sucesso">
          Sinistro registrado. Marque os documentos conforme forem chegando e registre os
          andamentos.
        </Alert>
      )}
      {etapa === 'negado' && s.motivo_negativa && (
        <Alert tom="erro">Negado: {s.motivo_negativa}</Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <ControlesSinistro id={id} etapa={etapa} />
          <ChecklistSinistro sinistroId={id} itens={det.checklist} documentos={det.documentos} />
          <section aria-labelledby="titulo-arquivos" className="space-y-3">
            <h2 id="titulo-arquivos" className="font-semibold">
              Arquivos
            </h2>
            <DocumentosAnexos documentos={det.documentos} />
            <EnvioDocumentos clienteId={s.cliente_id} tipos={tiposDoc} sinistroId={id} />
          </section>
          <AndamentosSinistro sinistroId={id} andamentos={det.andamentos} />
        </div>
        <aside className="space-y-4">
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Dados</h2>
              <Badge tom={TOM_ETAPA_SINISTRO[etapa]}>{ETAPAS_SINISTRO[etapa]}</Badge>
            </div>
            <dl className="divide-border divide-y">
              <Linha rotulo="Cliente">
                <Link href={`/clientes/${s.cliente_id}`} className="hover:underline">
                  {s.clientes?.nome}
                </Link>
              </Linha>
              {a && (
                <Linha rotulo="Apólice">
                  <Link href={`/apolices/${a.id}`} className="hover:underline">
                    {a.numero_apolice ?? a.numero_proposta ?? 'Ver apólice'}
                  </Link>
                  <span className="text-muted-foreground block text-xs font-normal">
                    {a.ramos?.nome} · {a.seguradoras?.nome}
                  </span>
                </Linha>
              )}
              {s.itens_apolice && <Linha rotulo="Item">{s.itens_apolice.descricao}</Linha>}
              <Linha rotulo="Responsável">{s.responsavel?.nome}</Linha>
              <Linha rotulo="Ocorrência">
                {formatarData(s.data_ocorrencia)}
                {s.hora_ocorrencia ? ` ${s.hora_ocorrencia.slice(0, 5)}` : ''}
              </Linha>
              {s.local_ocorrencia && <Linha rotulo="Local">{s.local_ocorrencia}</Linha>}
              <Linha rotulo="Aviso à seguradora">
                {s.data_aviso_seguradora ? formatarData(s.data_aviso_seguradora) : '—'}
              </Linha>
              {s.regulador && <Linha rotulo="Regulador">{s.regulador}</Linha>}
              {s.oficina && <Linha rotulo="Oficina / prestador">{s.oficina}</Linha>}
              <Linha rotulo="Prejuízo estimado">{moeda(s.valor_prejuizo)}</Linha>
              <Linha rotulo="Franquia">{moeda(s.valor_franquia)}</Linha>
              <Linha rotulo="Indenizado">
                {moeda(s.valor_indenizado)}
                {s.data_pagamento && (
                  <span className="text-muted-foreground block text-xs font-normal">
                    em {formatarData(s.data_pagamento)}
                  </span>
                )}
              </Linha>
            </dl>
          </Card>
          {(telefonesSeguradora.length > 0 || telefonesUniforte.length > 0) && (
            <Card className="space-y-4 p-5">
              <TelefonesCompactos
                titulo="Sinistro de transporte/carga – Uniforte 24h"
                telefones={telefonesUniforte}
              />
              <TelefonesCompactos
                titulo={`Assistência ${a?.seguradoras?.nome ?? 'da seguradora'}`}
                telefones={telefonesSeguradora}
              />
            </Card>
          )}
          {(s.descricao || s.terceiros) && (
            <Card className="space-y-3 p-5 text-sm">
              {s.descricao && (
                <div>
                  <h2 className="mb-1 font-semibold">O que aconteceu</h2>
                  <p className="whitespace-pre-line">{s.descricao}</p>
                </div>
              )}
              {s.terceiros && (
                <div>
                  <h2 className="mb-1 font-semibold">Terceiros</h2>
                  <p className="whitespace-pre-line">{s.terceiros}</p>
                </div>
              )}
            </Card>
          )}
        </aside>
      </div>
    </div>
  )
}

export default function PaginaSinistro(props: Props) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo {...props} />
    </Suspense>
  )
}
