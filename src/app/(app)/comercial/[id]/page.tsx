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
import { LinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import { contextoClientes } from '@/features/clientes/dados'
import { Cotacoes } from '@/features/comercial/componentes/cotacoes'
import { ControlesOportunidade } from '@/features/comercial/componentes/ficha-oportunidade'
import {
  carregarOportunidade,
  hojeSP,
  historicoEtapas,
  listarCotacoes,
  opcoesComercial,
} from '@/features/comercial/dados'
import {
  ETAPAS_FUNIL,
  MOTIVOS_PERDA_OPORTUNIDADE,
  ORIGENS_OPORTUNIDADE,
  TIPOS_OPORTUNIDADE,
  TOM_FUNIL,
  type EtapaFunil,
} from '@/features/comercial/esquemas'
import { listarTipos } from '@/features/documentos/dados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Oportunidade' }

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

async function Conteudo({ params, searchParams }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const sp = await searchParams
  const { supabase } = await contextoClientes()
  const [o, cotacoes, historico, opcoes, tipos] = await Promise.all([
    carregarOportunidade(supabase, id),
    listarCotacoes(supabase, { oportunidade: id }),
    historicoEtapas(supabase, id),
    opcoesComercial(supabase),
    listarTipos(supabase),
  ])
  if (!o) notFound()
  const etapa = o.etapa as EtapaFunil
  const clienteNome = o.clientes?.nome ?? ''
  let apolice: { id: string; numero: string | null } | null = null
  if (o.apolice_id) {
    const { data } = await supabase
      .from('apolices')
      .select('id, numero_apolice, numero_proposta')
      .eq('id', o.apolice_id)
      .maybeSingle()
    if (data) apolice = { id: data.id, numero: data.numero_apolice ?? data.numero_proposta }
  }

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo={clienteNome}
        descricao={[o.ramos?.nome, o.titulo].filter(Boolean).join(' · ') || 'Oportunidade'}
        voltarPara="/comercial"
        acoes={
          <Button asChild variant="contorno">
            <Link href={`/comercial/${id}/editar`}>
              <Pencil aria-hidden /> Editar
            </Link>
          </Button>
        }
      />
      {sp.salvo === 'novo' && (
        <Alert tom="sucesso">
          Oportunidade criada. Registre as cotações conforme forem chegando das seguradoras.
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <ControlesOportunidade
            id={id}
            clienteNome={clienteNome}
            etapa={etapa}
            proximoContato={o.proximo_contato}
            hoje={hojeSP()}
            temApolice={!!o.apolice_id}
          />
          <Cotacoes
            cotacoes={cotacoes}
            alvo={{ oportunidade: id }}
            clienteId={o.cliente_id}
            seguradoras={opcoes.seguradoras}
            produtos={opcoes.produtos}
            tiposDocumento={tipos}
          />
        </div>
        <aside className="space-y-6">
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Dados</h2>
              <Badge tom={TOM_FUNIL[etapa]}>{ETAPAS_FUNIL[etapa]}</Badge>
            </div>
            <dl className="divide-border divide-y">
              <Linha rotulo="Cliente">
                <Link href={`/clientes/${o.cliente_id}`} className="hover:underline">
                  {clienteNome}
                </Link>
                {o.clientes?.status === 'prospect' && (
                  <span className="text-muted-foreground block text-xs font-normal">Prospect</span>
                )}
              </Linha>
              <Linha rotulo="Tipo">
                {TIPOS_OPORTUNIDADE[o.tipo as keyof typeof TIPOS_OPORTUNIDADE] ?? o.tipo}
              </Linha>
              <Linha rotulo="Ramo">{o.ramos?.nome ?? '—'}</Linha>
              <Linha rotulo="Corretores">
                {[o.perfis?.nome, o.corretor2?.nome, o.corretor3?.nome]
                  .filter(Boolean)
                  .join(', ') || '—'}
              </Linha>
              <Linha rotulo="Prêmio estimado">
                {o.valor_estimado ? formatarMoeda(o.valor_estimado) : '—'}
              </Linha>
              <Linha rotulo="Previsão">
                {o.data_prevista ? formatarData(o.data_prevista) : '—'}
              </Linha>
              <Linha rotulo="Origem">
                {o.origem
                  ? (ORIGENS_OPORTUNIDADE[o.origem as keyof typeof ORIGENS_OPORTUNIDADE] ??
                    o.origem)
                  : '—'}
              </Linha>
              {o.motivo_perda && (
                <Linha rotulo="Motivo da perda">
                  {MOTIVOS_PERDA_OPORTUNIDADE[
                    o.motivo_perda as keyof typeof MOTIVOS_PERDA_OPORTUNIDADE
                  ] ?? o.motivo_perda}
                </Linha>
              )}
              {apolice && (
                <Linha rotulo="Apólice">
                  <Link href={`/apolices/${apolice.id}`} className="hover:underline">
                    {apolice.numero ?? 'Ver apólice'}
                  </Link>
                </Linha>
              )}
            </dl>
            {o.observacoes && (
              <p className="border-border mt-2 border-t pt-3 text-sm whitespace-pre-line">
                {o.observacoes}
              </p>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Histórico</h2>
            <LinhaDoTempo
              eventos={historico.map((h) => ({
                id: h.id,
                quando: h.em,
                titulo: ETAPAS_FUNIL[h.etapa as EtapaFunil] ?? h.etapa,
                autor: h.perfis?.nome ?? undefined,
                tom: h.etapa === 'ganha' ? 'destaque' : h.etapa === 'perdida' ? 'erro' : 'padrao',
              }))}
            />
          </Card>
        </aside>
      </div>
    </div>
  )
}

export default function PaginaOportunidade(props: Props) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo {...props} />
    </Suspense>
  )
}
