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
import { DocumentosOperacao } from '@/features/credito/componentes/documentos-operacao'
import { ComissoesOperacao, ControlesOperacao } from '@/features/credito/componentes/ficha-operacao'
import { carregarOperacao, comissoesDaOperacao } from '@/features/credito/dados'
import {
  BASES_COMISSAO,
  ETAPAS_OPERACAO,
  MODALIDADES,
  TOM_ETAPA_OPERACAO,
  type EtapaOperacao,
} from '@/features/credito/esquemas'
import { listarTipos } from '@/features/documentos/dados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Operação' }

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const pct = (v: number | null) => (v === null ? '—' : `${String(v).replace('.', ',')}%`)
const moeda = (v: number | null) => (v === null ? '—' : formatarMoeda(v))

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
  const [o, comissoes, tipos, docs] = await Promise.all([
    carregarOperacao(supabase, id),
    comissoesDaOperacao(supabase, id),
    listarTipos(supabase),
    supabase
      .from('documentos')
      .select('id, nome, versao_atual, documento_versoes(id, versao)')
      .eq('operacao_id', id)
      .is('excluido_em', null)
      .order('criado_em', { ascending: false }),
  ])
  if (!o) notFound()
  const produto = o.produtos_financeiros
  const consorcio = produto?.modalidade === 'consorcio'
  const etapa = o.etapa as EtapaOperacao

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo={o.clientes?.nome ?? 'Operação'}
        descricao={[produto?.nome, produto?.instituicoes_financeiras?.nome]
          .filter(Boolean)
          .join(' · ')}
        voltarPara="/credito"
        acoes={
          <Button asChild variant="contorno">
            <Link href={`/credito/${id}/editar`}>
              <Pencil aria-hidden /> Editar
            </Link>
          </Button>
        }
      />
      {sp.salvo === 'novo' && (
        <Alert tom="sucesso">Operação cadastrada. Anexe a simulação ou o contrato abaixo.</Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <ControlesOperacao id={id} etapa={etapa} modalidade={produto?.modalidade ?? 'outro'} />
          <section aria-labelledby="titulo-comissoes" className="space-y-3">
            <h2 id="titulo-comissoes" className="font-semibold">
              Comissão
            </h2>
            <ComissoesOperacao comissoes={comissoes} />
          </section>
          <section aria-labelledby="titulo-docs" className="space-y-3">
            <h2 id="titulo-docs" className="font-semibold">
              Documentos
            </h2>
            <DocumentosOperacao
              operacaoId={id}
              clienteId={o.cliente_id}
              documentos={docs.data ?? []}
              tipos={tipos}
            />
          </section>
        </div>
        <aside>
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Dados</h2>
              <Badge tom={TOM_ETAPA_OPERACAO[etapa]}>{ETAPAS_OPERACAO[etapa]}</Badge>
            </div>
            <dl className="divide-border divide-y">
              <Linha rotulo="Cliente">
                <Link href={`/clientes/${o.cliente_id}`} className="hover:underline">
                  {o.clientes?.nome}
                </Link>
              </Linha>
              <Linha rotulo="Modalidade">
                {MODALIDADES[produto?.modalidade as keyof typeof MODALIDADES] ?? '—'}
              </Linha>
              {consorcio ? (
                <>
                  <Linha rotulo="Carta">{moeda(o.valor_carta)}</Linha>
                  <Linha rotulo="Grupo / cota">
                    {o.grupo ?? '—'} / {o.cota ?? '—'}
                  </Linha>
                  <Linha rotulo="Taxa de administração">{pct(o.taxa)}</Linha>
                </>
              ) : (
                <>
                  <Linha rotulo="Solicitado">{moeda(o.valor_solicitado)}</Linha>
                  <Linha rotulo="Liberado">{moeda(o.valor_liberado)}</Linha>
                  <Linha rotulo="Juros ao mês">{pct(o.taxa)}</Linha>
                  <Linha rotulo="Contrato">{o.numero_contrato ?? '—'}</Linha>
                </>
              )}
              <Linha rotulo="Prazo">{o.prazo_meses ? `${o.prazo_meses} meses` : '—'}</Linha>
              <Linha rotulo="Parcela">{moeda(o.valor_parcela)}</Linha>
              <Linha rotulo={consorcio ? 'Adesão' : 'Contratação'}>
                {o.data_contratacao ? formatarData(o.data_contratacao) : '—'}
              </Linha>
              <Linha rotulo={consorcio ? 'Contemplação' : 'Liberação'}>
                {o.data_liberacao ? formatarData(o.data_liberacao) : '—'}
              </Linha>
              {consorcio && o.valor_liberado !== null && (
                <Linha rotulo="Crédito liberado">{moeda(o.valor_liberado)}</Linha>
              )}
              {!consorcio && (o.bens || o.garantia) && (
                <Linha rotulo="Garantia">
                  {[o.bens?.descricao, o.garantia].filter(Boolean).join(' · ')}
                </Linha>
              )}
              <Linha rotulo="Comissão">
                {pct(o.percentual_comissao)}{' '}
                {BASES_COMISSAO[o.base_comissao as keyof typeof BASES_COMISSAO]?.toLowerCase()}
                {o.meses_comissao > 1 && ` em ${o.meses_comissao} meses`}
              </Linha>
              <Linha rotulo="Divisão">
                {[
                  o.percentual_parceiro > 0 ? `Uniforte ${pct(o.percentual_parceiro)}` : null,
                  ...o.operacao_corretores.map(
                    (c) => `${c.perfis?.nome.split(' ')[0] ?? '—'} ${pct(c.percentual)}`,
                  ),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Linha>
              {o.motivo && <Linha rotulo="Motivo">{o.motivo}</Linha>}
            </dl>
            {o.observacoes && (
              <p className="border-border mt-2 border-t pt-3 text-sm whitespace-pre-line">
                {o.observacoes}
              </p>
            )}
            {produto?.instituicoes_financeiras?.portal && (
              <a
                href={produto.instituicoes_financeiras.portal}
                target="_blank"
                rel="noreferrer"
                className="text-azul-violeta mt-3 block text-sm hover:underline"
              >
                Abrir portal da {produto.instituicoes_financeiras.nome}
              </a>
            )}
          </Card>
        </aside>
      </div>
    </div>
  )
}

export default function PaginaOperacao(props: Props) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo {...props} />
    </Suspense>
  )
}
