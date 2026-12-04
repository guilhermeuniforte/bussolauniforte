'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Pencil, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import {
  ajustarComissaoCredito,
  limparRecebimentoCredito,
  mudarEtapaOperacao,
  registrarRecebimentoCredito,
} from '../acoes'
import {
  ETAPAS_OPERACAO,
  RECEBIMENTO_CREDITO,
  STATUS_COMISSAO_CREDITO,
  TOM_COMISSAO_CREDITO,
  etapasDaModalidade,
  type EtapaOperacao,
} from '../esquemas'

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v).replace('.', ',')
const competencia = (d: string) => {
  const [a, m] = d.split('-')
  return `${m}/${a}`
}
const centavos = (v: number | null | undefined) => (v ? String(Math.round(v * 100)) : '')

/** Etapas clicáveis; recusar/cancelar pede o motivo. */
export function ControlesOperacao({
  id,
  etapa,
  modalidade,
}: {
  id: string
  etapa: EtapaOperacao
  modalidade: string
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [pedindoMotivo, setPedindoMotivo] = useState<EtapaOperacao | null>(null)
  const [motivo, setMotivo] = useState('')
  const etapas = etapasDaModalidade(modalidade)
  const fluxo: EtapaOperacao[] = etapas.filter((e) => e !== 'recusada' && e !== 'cancelada')
  const fim = etapas.filter((e) => e === 'recusada' || e === 'cancelada')

  function mudar(nova: EtapaOperacao, m: string | null = null) {
    iniciar(async () => {
      const r = await mudarEtapaOperacao({ id, etapa: nova, motivo: m })
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(`Etapa: ${ETAPAS_OPERACAO[nova]}`)
        router.refresh()
      }
    })
  }

  return (
    <Card className="space-y-3 p-5">
      <p className="text-muted-foreground text-sm">Etapa</p>
      <ol className="flex flex-wrap gap-2" aria-label="Etapas da operação">
        {fluxo.map((e, i) => {
          const atual = e === etapa
          const passou = fluxo.indexOf(etapa) > i
          return (
            <li key={e}>
              <button
                type="button"
                disabled={pendente || atual}
                aria-current={atual ? 'step' : undefined}
                onClick={() => mudar(e)}
                className={cn(
                  'focus-visible:ring-azul-violeta inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default',
                  atual
                    ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                    : passou
                      ? 'border-border bg-muted hover:bg-muted/70'
                      : 'border-border bg-card hover:bg-muted',
                )}
              >
                {passou && <Check className="size-3.5" aria-hidden />}
                {ETAPAS_OPERACAO[e]}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        {fim
          .filter((e) => e !== etapa)
          .map((e) => (
            <Button
              key={e}
              size="sm"
              variant="contorno"
              disabled={pendente}
              onClick={() => {
                setMotivo('')
                setPedindoMotivo(e)
              }}
            >
              Marcar como {ETAPAS_OPERACAO[e].toLowerCase()}
            </Button>
          ))}
      </div>
      <p className="text-muted-foreground text-xs">
        {modalidade === 'consorcio'
          ? 'A comissão é lançada quando o consórcio é contratado.'
          : 'A comissão é lançada quando o crédito é liberado (informe o valor liberado).'}
      </p>
      <Dialog open={!!pedindoMotivo} onOpenChange={(a) => !a && setPedindoMotivo(null)}>
        <DialogContent>
          <DialogTitle>
            {pedindoMotivo && `Marcar como ${ETAPAS_OPERACAO[pedindoMotivo].toLowerCase()}`}
          </DialogTitle>
          <DialogDescription>As comissões ainda não recebidas são canceladas.</DialogDescription>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="motivo-op">Motivo</Label>
            <Input
              id="motivo-op"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={300}
            />
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="fantasma" onClick={() => setPedindoMotivo(null)}>
              Cancelar
            </Button>
            <Button
              variant="perigo"
              disabled={!motivo.trim() || pendente}
              onClick={() => {
                if (pedindoMotivo) mudar(pedindoMotivo, motivo.trim())
                setPedindoMotivo(null)
              }}
            >
              Confirmar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

export type LinhaComissaoCredito = {
  id: string
  numero: number
  competencia: string
  valor_base: number
  percentual: number | null
  valor_bruto: number
  percentual_parceiro: number
  valor_parceiro: number
  valor_corretora: number
  recebimento: string
  status: string
  valor_recebido: number | null
  data_recebimento: string | null
  diferenca: number | null
  ajuste_manual: boolean
  observacoes: string | null
  comissao_credito_corretores: {
    corretor_id: string
    percentual: number
    valor: number
    perfis: { nome: string } | null
  }[]
}

export function AcoesComissaoCredito({ c }: { c: LinhaComissaoCredito }) {
  const router = useRouter()
  if (c.status === 'cancelada') return null
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {c.status === 'prevista' ? (
        <DialogoFormulario
          titulo="Registrar recebimento"
          descricao={`Esperado para a corretora: ${formatarMoeda(c.valor_corretora)}`}
          mensagemOk="Recebimento registrado."
          acao={registrarRecebimentoCredito}
          gatilho={
            <Button size="sm" variant="contorno">
              Recebida
            </Button>
          }
        >
          {(estado) => (
            <div className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={c.id} />
              <CampoMascara
                nome="valor_recebido"
                rotulo="Valor recebido (R$)"
                mascara="moeda"
                valorInicial={centavos(c.valor_corretora)}
                erro={estado.campos?.valor_recebido}
              />
              <CampoMascara
                nome="data_recebimento"
                rotulo="Data"
                mascara="data"
                valorInicial={formatarData(new Date())}
                erro={estado.campos?.data_recebimento}
              />
            </div>
          )}
        </DialogoFormulario>
      ) : (
        <ConfirmarAcao
          titulo="Desfazer o recebimento?"
          descricao="A comissão volta a ficar prevista."
          textoConfirmar="Desfazer"
          perigo={false}
          gatilho={
            <Button size="sm" variant="fantasma" aria-label="Desfazer recebimento">
              <Undo2 aria-hidden />
            </Button>
          }
          aoConfirmar={async () => {
            const r = await limparRecebimentoCredito(c.id)
            if (r.erro) toast.error(r.erro)
            else router.refresh()
          }}
        />
      )}
      <DialogoFormulario
        titulo="Ajustar comissão"
        descricao="Ajuste manual fica marcado e registrado na auditoria; o sistema não recalcula mais esta parte."
        mensagemOk="Comissão ajustada."
        acao={ajustarComissaoCredito}
        gatilho={
          <Button size="sm" variant="fantasma" aria-label="Ajustar comissão">
            <Pencil aria-hidden />
          </Button>
        }
      >
        {(estado) => (
          <div className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="id" value={c.id} />
            <CampoMascara
              nome="valor_bruto"
              rotulo="Comissão total (R$)"
              mascara="moeda"
              valorInicial={centavos(c.valor_bruto)}
              erro={estado.campos?.valor_bruto}
            />
            <div className="space-y-1.5">
              <Label htmlFor="percentual_parceiro">Parceiro (%)</Label>
              <Input
                id="percentual_parceiro"
                name="percentual_parceiro"
                defaultValue={pct(c.percentual_parceiro)}
              />
              {estado.campos?.percentual_parceiro && (
                <p className="text-status-erro text-sm">{estado.campos.percentual_parceiro}</p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="observacoes-aj">Motivo do ajuste</Label>
              <Input id="observacoes-aj" name="observacoes" defaultValue={c.observacoes ?? ''} />
            </div>
          </div>
        )}
      </DialogoFormulario>
    </div>
  )
}

export function ComissoesOperacao({ comissoes }: { comissoes: LinhaComissaoCredito[] }) {
  if (comissoes.length === 0)
    return (
      <EstadoVazio
        className="py-6"
        titulo="Nenhuma comissão lançada ainda"
        descricao="Ela aparece aqui quando a venda se concretiza (consórcio contratado ou crédito liberado)."
      />
    )
  const ativas = comissoes.filter((c) => c.status !== 'cancelada')
  const total = ativas.reduce((s, c) => s + c.valor_corretora, 0)
  const recebido = ativas.reduce((s, c) => s + (c.valor_recebido ?? 0), 0)
  return (
    <div className="space-y-3">
      <p className="text-sm">
        Corretora: <strong>{formatarMoeda(total)}</strong> · recebido {formatarMoeda(recebido)} ·{' '}
        {RECEBIMENTO_CREDITO[comissoes[0].recebimento as keyof typeof RECEBIMENTO_CREDITO]}
      </p>
      <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
        {comissoes.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {competencia(c.competencia)}
                {comissoes.length > 1 && (
                  <span className="text-muted-foreground font-normal"> · parte {c.numero}</span>
                )}
              </p>
              <p className="text-muted-foreground text-xs">
                {pct(c.percentual)}% de {formatarMoeda(c.valor_base)} ={' '}
                {formatarMoeda(c.valor_bruto)}
                {c.percentual_parceiro > 0 &&
                  ` · Uniforte ${formatarMoeda(c.valor_parceiro)}`} ·{' '}
                {c.comissao_credito_corretores
                  .map((r) => `${r.perfis?.nome.split(' ')[0] ?? '—'} ${formatarMoeda(r.valor)}`)
                  .join(' · ')}
                {c.ajuste_manual && ' · ajustada à mão'}
              </p>
              {c.valor_recebido !== null && (
                <p className="text-xs">
                  Recebido {formatarMoeda(c.valor_recebido)}
                  {c.data_recebimento && ` em ${formatarData(c.data_recebimento)}`}
                  {c.diferenca ? (
                    <span className="text-status-atencao">
                      {' '}
                      · diferença {formatarMoeda(c.diferenca)}
                    </span>
                  ) : null}
                </p>
              )}
            </div>
            <span className="font-medium tabular-nums">{formatarMoeda(c.valor_corretora)}</span>
            <Badge
              tom={TOM_COMISSAO_CREDITO[c.status as keyof typeof TOM_COMISSAO_CREDITO] ?? 'neutro'}
            >
              {STATUS_COMISSAO_CREDITO[c.status as keyof typeof STATUS_COMISSAO_CREDITO] ??
                c.status}
            </Badge>
            <AcoesComissaoCredito c={c} />
          </li>
        ))}
      </ul>
    </div>
  )
}
