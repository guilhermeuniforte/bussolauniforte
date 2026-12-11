'use client'

import { useActionState, useEffect, useRef, useTransition } from 'react'
import Link from 'next/link'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { EstadoVazio } from '@/components/padroes/estados'
import { LinhaDoTempo, type EventoLinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { anotarRenovacao, mudarEtapa, type EstadoRenovacao } from '../acoes'
import { ETAPAS_RENOVACAO, TOM_ETAPA, textoPrazo, tomPrazo, type EtapaRenovacao } from '../esquemas'

export type LinhaRenovacao90 = {
  apolice_id: string
  renovacao_id: string | null
  cliente_id: string
  cliente_nome: string
  ramo: string
  seguradora: string
  numero_apolice: string | null
  fim_vigencia: string
  dias: number
  premio_total: number
  etapa: string
  corretores: string | null
  movimentos: number
  ultimo_resumo: string | null
  eventos: EventoLinhaDoTempo[]
}

/** Etapas que dá para escolher aqui; "Perdida" pede o motivo, na ficha da renovação. */
const ETAPAS_RAPIDAS: EtapaRenovacao[] = [
  'a_iniciar',
  'em_cotacao',
  'proposta_enviada',
  'renovada',
  'nao_renovar',
]

function MudarEtapa({ id, etapa }: { id: string; etapa: string }) {
  const [pendente, iniciar] = useTransition()
  return (
    <div role="group" aria-label="Etapa da renovação" className="flex flex-wrap gap-1">
      {ETAPAS_RAPIDAS.map((e) => (
        <Button
          key={e}
          size="sm"
          variant={e === etapa ? 'default' : 'contorno'}
          aria-pressed={e === etapa}
          disabled={pendente || e === etapa}
          onClick={() =>
            iniciar(async () => {
              const r = await mudarEtapa({ id, etapa: e })
              if (r.erro) toast.error(r.erro)
              else toast.success(`Renovação: ${ETAPAS_RENOVACAO[e]}.`)
            })
          }
        >
          {ETAPAS_RENOVACAO[e]}
        </Button>
      ))}
    </div>
  )
}

function Anotar({ apoliceId }: { apoliceId: string }) {
  const [estado, enviar, enviando] = useActionState<EstadoRenovacao, FormData>(
    anotarRenovacao.bind(null, apoliceId),
    {},
  )
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (estado.ok) {
      toast.success('Andamento anotado.')
      form.current?.reset()
    }
  }, [estado])
  return (
    <form ref={form} action={enviar} className="space-y-2" noValidate>
      <Label htmlFor={`texto-${apoliceId}`}>Anotar andamento</Label>
      <Textarea
        id={`texto-${apoliceId}`}
        name="texto"
        rows={2}
        maxLength={600}
        placeholder="Ex.: Mandei a cotação de 3 seguradoras para o cliente."
      />
      {(estado.erro || estado.campos?.texto) && (
        <Alert tom="erro">{estado.campos?.texto ?? estado.erro}</Alert>
      )}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Anotar'}
        </Button>
      </div>
    </form>
  )
}

/** Aba "Próximos 90 dias": um bloco por apólice, da que vence hoje à mais distante. */
export function Renovacoes90Dias({ linhas }: { linhas: LinhaRenovacao90[] }) {
  if (linhas.length === 0)
    return (
      <EstadoVazio
        titulo="Nada vence nos próximos 90 dias"
        descricao="As apólices aparecem aqui 90 dias antes do fim da vigência."
      />
    )
  return (
    <ul className="space-y-3" aria-label="Renovações dos próximos 90 dias">
      {linhas.map((l) => (
        <li key={l.apolice_id}>
          <details className="group rounded-cartao border-border bg-card border">
            <summary className="flex cursor-pointer list-none flex-wrap items-start gap-3 p-4 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-estrutura font-semibold">{l.cliente_nome}</span>
                  <Badge tom={TOM_ETAPA[l.etapa as EtapaRenovacao] ?? 'neutro'}>
                    {ETAPAS_RENOVACAO[l.etapa as EtapaRenovacao] ?? l.etapa}
                  </Badge>
                </div>
                <p className="text-muted-foreground text-sm">
                  {l.ramo}
                  {l.numero_apolice ? ` ${l.numero_apolice}` : ''} · {l.seguradora}
                  {Number(l.premio_total) > 0 ? ` · ${formatarMoeda(Number(l.premio_total))}` : ''}
                  {l.corretores ? ` · ${l.corretores}` : ''}
                </p>
                {l.ultimo_resumo && (
                  <p className="text-muted-foreground truncate text-xs">
                    Último: {l.ultimo_resumo}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3 text-right text-xs">
                <div>
                  <Badge tom={tomPrazo(l.dias, l.etapa)}>{textoPrazo(l.dias)}</Badge>
                  <p className="text-muted-foreground mt-1">{formatarData(l.fim_vigencia)}</p>
                  <p className="text-muted-foreground">{l.movimentos} no histórico</p>
                </div>
                <ChevronDown
                  aria-hidden
                  className="text-muted-foreground size-5 transition-transform group-open:rotate-180"
                />
              </div>
            </summary>
            <div className="border-border space-y-4 border-t p-4">
              {l.renovacao_id && <MudarEtapa id={l.renovacao_id} etapa={l.etapa} />}
              <div className="flex flex-wrap gap-2">
                {l.renovacao_id && (
                  <Button asChild size="sm" variant="fantasma">
                    <Link href={`/renovacoes/${l.renovacao_id}`}>
                      <ExternalLink aria-hidden /> Ficha da renovação
                    </Link>
                  </Button>
                )}
                <Button asChild size="sm" variant="fantasma">
                  <Link href={`/apolices/${l.apolice_id}`}>Apólice</Link>
                </Button>
                <Button asChild size="sm" variant="fantasma">
                  <Link href={`/clientes/${l.cliente_id}`}>Cliente</Link>
                </Button>
              </div>
              <Anotar apoliceId={l.apolice_id} />
              {l.eventos.length ? (
                <LinhaDoTempo eventos={l.eventos} />
              ) : (
                <p className="text-muted-foreground text-sm">
                  Ainda sem e-mails ou anotações sobre esta renovação.
                </p>
              )}
            </div>
          </details>
        </li>
      ))}
    </ul>
  )
}
