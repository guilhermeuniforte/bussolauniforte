'use client'

import { useActionState, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatarData, formatarDataHora, formatarMoeda } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import {
  adicionarResponsavel,
  mudarEtapa,
  removerResponsavel,
  salvarObservacoes,
  type EstadoRenovacao,
} from '../acoes'
import {
  ETAPAS_RENOVACAO,
  MOTIVOS_PERDA,
  textoPrazo,
  TOM_ETAPA,
  tomPrazo,
  type EtapaRenovacao,
  type MotivoPerda,
} from '../esquemas'
import { DialogoMotivoPerda } from './motivo-perda'

export type DadosFicha = {
  id: string
  etapa: string
  motivo_perda: string | null
  observacoes: string | null
  data_vencimento: string
  dias: number
  concluida_em: string | null
  criada_pela_rotina: boolean
  apolice: {
    id: string
    numero: string | null
    seguradora: string
    ramo: string
    premio_total: number
    comissao_total: number
    cliente_id: string
    cliente_nome: string
  }
  nova_apolice: { id: string; numero: string | null } | null
  responsaveis: { id: string; nome: string }[]
}

export function FichaRenovacao({
  r,
  corretores,
}: {
  r: DadosFicha
  corretores: { id: string; nome: string }[]
}) {
  const router = useRouter()
  const [enviando, iniciar] = useTransition()
  const [perdendo, setPerdendo] = useState(false)
  const [novoResp, setNovoResp] = useState('')
  const [estadoObs, enviarObs, salvandoObs] = useActionState<EstadoRenovacao, FormData>(
    async (a, f) => {
      const res = await salvarObservacoes(a, f)
      if (res.ok) toast.success('Observações salvas.')
      return res
    },
    {},
  )

  function etapa(e: EtapaRenovacao, motivo: MotivoPerda | null = null) {
    iniciar(async () => {
      const res = await mudarEtapa({ id: r.id, etapa: e, motivo_perda: motivo })
      if (res.erro) toast.error(res.erro)
      else {
        toast.success(`Etapa: ${ETAPAS_RENOVACAO[e]}`)
        router.refresh()
      }
    })
  }

  const disponiveis = corretores.filter((c) => !r.responsaveis.some((p) => p.id === c.id))

  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link
              href={`/clientes/${r.apolice.cliente_id}`}
              className="text-lg font-semibold hover:underline"
            >
              {r.apolice.cliente_nome}
            </Link>
            <p className="text-muted-foreground text-sm">
              {r.apolice.ramo} · {r.apolice.seguradora} ·{' '}
              <Link href={`/apolices/${r.apolice.id}`} className="underline">
                {r.apolice.numero ? `Apólice ${r.apolice.numero}` : 'Ver apólice'}
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tom={tomPrazo(r.dias, r.etapa)}>{textoPrazo(r.dias)}</Badge>
            <Badge tom={TOM_ETAPA[r.etapa as EtapaRenovacao] ?? 'neutro'}>
              {ETAPAS_RENOVACAO[r.etapa as EtapaRenovacao] ?? r.etapa}
            </Badge>
          </div>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground text-xs">Vencimento</dt>
            <dd className="font-medium">{formatarData(r.data_vencimento)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Prêmio atual</dt>
            <dd className="font-medium tabular-nums">{formatarMoeda(r.apolice.premio_total)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Comissão atual</dt>
            <dd className="font-medium tabular-nums">{formatarMoeda(r.apolice.comissao_total)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Origem</dt>
            <dd className="font-medium">
              {r.criada_pela_rotina ? 'Criada pela rotina diária' : 'Criada manualmente'}
            </dd>
          </div>
        </dl>
        {r.nova_apolice ? (
          <p className="bg-status-ok/10 text-status-ok rounded-campo px-4 py-3 text-sm">
            Renovada:{' '}
            <Link href={`/apolices/${r.nova_apolice.id}`} className="font-medium underline">
              {r.nova_apolice.numero ? `apólice ${r.nova_apolice.numero}` : 'ver a nova apólice'}
            </Link>
          </p>
        ) : (
          <Button asChild>
            <Link href={`/apolices/nova?renovar=${r.apolice.id}`}>
              <RefreshCw aria-hidden /> Renovar (cadastrar a nova apólice)
            </Link>
          </Button>
        )}
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Etapa</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Etapa da renovação">
          {(Object.keys(ETAPAS_RENOVACAO) as EtapaRenovacao[]).map((e) => (
            <Button
              key={e}
              size="sm"
              variant={r.etapa === e ? 'secundario' : 'contorno'}
              aria-pressed={r.etapa === e}
              disabled={enviando || r.etapa === e}
              onClick={() => (e === 'perdida' ? setPerdendo(true) : etapa(e))}
              className={cn(r.etapa === e && 'disabled:opacity-100')}
            >
              {ETAPAS_RENOVACAO[e]}
            </Button>
          ))}
        </div>
        {r.etapa === 'perdida' && r.motivo_perda && (
          <p className="text-sm">
            Motivo da perda:{' '}
            <strong>{MOTIVOS_PERDA[r.motivo_perda as MotivoPerda] ?? r.motivo_perda}</strong>
          </p>
        )}
        {r.concluida_em && (
          <p className="text-muted-foreground text-xs">
            Concluída em {formatarDataHora(r.concluida_em)}
          </p>
        )}
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Responsáveis</h2>
        <p className="text-muted-foreground text-xs">
          Todos recebem os avisos. Mudar aqui não altera a divisão de comissão da apólice.
        </p>
        <ul className="flex flex-wrap gap-2">
          {r.responsaveis.map((p) => (
            <li
              key={p.id}
              className="bg-muted flex min-h-9 items-center gap-1 rounded-full pr-1 pl-4 text-sm"
            >
              {p.nome}
              <button
                type="button"
                aria-label={`Tirar ${p.nome}`}
                disabled={enviando}
                onClick={() =>
                  iniciar(async () => {
                    const res = await removerResponsavel(r.id, p.id)
                    if (res.erro) toast.error(res.erro)
                    else router.refresh()
                  })
                }
                className="hover:bg-background flex size-7 items-center justify-center rounded-full"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
          {!r.responsaveis.length && (
            <li className="text-status-atencao text-sm">Nenhum responsável: inclua alguém.</li>
          )}
        </ul>
        {disponiveis.length > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="novo-responsavel">Incluir responsável</Label>
              <select
                id="novo-responsavel"
                value={novoResp}
                onChange={(e) => setNovoResp(e.target.value)}
                className="border-border bg-background focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none"
              >
                <option value="">Escolha…</option>
                {disponiveis.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="contorno"
              disabled={!novoResp || enviando}
              onClick={() =>
                iniciar(async () => {
                  const res = await adicionarResponsavel(r.id, novoResp)
                  if (res.erro) toast.error(res.erro)
                  else {
                    setNovoResp('')
                    router.refresh()
                  }
                })
              }
            >
              <Plus aria-hidden /> Incluir
            </Button>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <form action={enviarObs} className="space-y-3">
          <input type="hidden" name="id" value={r.id} />
          <Label htmlFor="observacoes" className="font-semibold">
            Observações
          </Label>
          <Textarea
            id="observacoes"
            name="observacoes"
            rows={4}
            defaultValue={r.observacoes ?? ''}
            placeholder="Cotações pedidas, retorno do cliente, condições…"
          />
          {estadoObs.erro && <p className="text-status-erro text-sm">{estadoObs.erro}</p>}
          <div className="flex justify-end">
            <Button type="submit" variant="contorno" disabled={salvandoObs}>
              {salvandoObs ? 'Salvando…' : 'Salvar observações'}
            </Button>
          </div>
        </form>
      </Card>

      <DialogoMotivoPerda
        key={String(perdendo)}
        aberto={perdendo}
        enviando={enviando}
        aoFechar={() => setPerdendo(false)}
        aoConfirmar={(m) => {
          setPerdendo(false)
          etapa('perdida', m)
        }}
      />
    </div>
  )
}
