'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarClock, Check } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MASCARAS } from '@/lib/br/mascaras'
import { dataBrParaIso } from '@/lib/br/validacoes'
import { formatarData } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { definirProximoContato, mudarEtapaOportunidade } from '../acoes'
import {
  ETAPAS_ABERTAS_FUNIL,
  ETAPAS_FUNIL,
  MOTIVOS_PERDA_OPORTUNIDADE,
  textoFollowUp,
  type EtapaFunil,
  type MotivoPerdaOportunidade,
} from '../esquemas'
import { DialogoGanhar } from './painel-funil'

const somarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** Etapas (clicáveis), ganhar/perder e próximo contato. */
export function ControlesOportunidade({
  id,
  clienteNome,
  etapa,
  proximoContato,
  hoje,
  temApolice,
}: {
  id: string
  clienteNome: string
  etapa: EtapaFunil
  proximoContato: string | null
  hoje: string
  temApolice: boolean
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [ganhando, setGanhando] = useState(false)
  const [perdendo, setPerdendo] = useState(false)
  const [motivo, setMotivo] = useState<MotivoPerdaOportunidade | ''>('')
  const [dataTexto, setDataTexto] = useState(proximoContato ? formatarData(proximoContato) : '')
  const concluida = etapa === 'ganha' || etapa === 'perdida'

  function mudar(nova: EtapaFunil, motivoPerda: MotivoPerdaOportunidade | null = null) {
    iniciar(async () => {
      const r = await mudarEtapaOportunidade({ id, etapa: nova, motivo_perda: motivoPerda })
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(`Etapa: ${ETAPAS_FUNIL[nova]}`)
        router.refresh()
      }
    })
  }

  function salvarContato(iso: string | null) {
    iniciar(async () => {
      const r = await definirProximoContato(id, iso)
      if (r.erro) toast.error(r.erro)
      else {
        setDataTexto(iso ? formatarData(iso) : '')
        toast.success(iso ? `Próximo contato: ${formatarData(iso)}` : 'Próximo contato removido.')
        router.refresh()
      }
    })
  }

  const follow = textoFollowUp(proximoContato, hoje)

  return (
    <Card className="space-y-5 p-5">
      <div>
        <p className="text-muted-foreground mb-2 text-sm">Etapa</p>
        <ol className="flex flex-wrap gap-2" aria-label="Etapas do funil">
          {ETAPAS_ABERTAS_FUNIL.map((e, i) => {
            const atual = e === etapa
            const passou = !concluida && ETAPAS_ABERTAS_FUNIL.indexOf(etapa) > i
            return (
              <li key={e}>
                <button
                  type="button"
                  disabled={pendente || atual}
                  onClick={() => mudar(e)}
                  aria-current={atual ? 'step' : undefined}
                  className={cn(
                    'focus-visible:ring-azul-violeta inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default',
                    atual
                      ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                      : passou
                        ? 'border-border bg-muted text-foreground hover:bg-muted/70'
                        : 'border-border bg-card hover:bg-muted',
                  )}
                >
                  {passou && <Check className="size-3.5" aria-hidden />}
                  {ETAPAS_FUNIL[e]}
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          {etapa !== 'ganha' && (
            <Button
              size="sm"
              variant="secundario"
              disabled={pendente}
              onClick={() => setGanhando(true)}
            >
              Marcar como ganha
            </Button>
          )}
          {etapa !== 'perdida' && (
            <Button
              size="sm"
              variant="contorno"
              disabled={pendente}
              onClick={() => setPerdendo(true)}
            >
              Marcar como perdida
            </Button>
          )}
          {etapa === 'ganha' && !temApolice && (
            <Button size="sm" asChild>
              <Link href={`/apolices/nova?oportunidade=${id}`}>Cadastrar a apólice</Link>
            </Button>
          )}
        </div>
      </div>

      {!concluida && (
        <div className="border-border space-y-2 border-t pt-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <CalendarClock className="size-4" aria-hidden /> Próximo contato
            {follow && (
              <span
                className={cn(
                  'font-normal',
                  proximoContato && proximoContato < hoje
                    ? 'text-status-erro'
                    : 'text-muted-foreground',
                )}
              >
                · {follow}
              </span>
            )}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            {[
              ['Amanhã', 1],
              ['Em 3 dias', 3],
              ['Em 1 semana', 7],
            ].map(([r, d]) => (
              <Button
                key={r}
                size="sm"
                variant="contorno"
                disabled={pendente}
                onClick={() => salvarContato(somarDias(hoje, d as number))}
              >
                {r}
              </Button>
            ))}
            <div className="flex items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="proximo-contato" className="sr-only">
                  Data do próximo contato
                </Label>
                <Input
                  id="proximo-contato"
                  className="w-36"
                  placeholder="dd/mm/aaaa"
                  inputMode="numeric"
                  value={dataTexto}
                  onChange={(e) => setDataTexto(MASCARAS.data(e.target.value))}
                />
              </div>
              <Button
                size="sm"
                variant="fantasma"
                disabled={pendente}
                onClick={() => {
                  if (!dataTexto) return salvarContato(null)
                  const iso = dataBrParaIso(dataTexto)
                  if (!iso) toast.error('Data inválida (dd/mm/aaaa).')
                  else salvarContato(iso)
                }}
              >
                {dataTexto ? 'Salvar data' : 'Sem data'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <DialogoGanhar
        linha={ganhando ? { id, cliente_nome: clienteNome } : null}
        aoFechar={() => setGanhando(false)}
        aoSoMarcar={() => {
          setGanhando(false)
          mudar('ganha')
        }}
      />
      <Dialog open={perdendo} onOpenChange={setPerdendo}>
        <DialogContent>
          <DialogTitle>Por que a oportunidade foi perdida?</DialogTitle>
          <DialogDescription>{clienteNome}</DialogDescription>
          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Motivo</legend>
            {Object.entries(MOTIVOS_PERDA_OPORTUNIDADE).map(([v, r]) => (
              <label
                key={v}
                className="border-border has-[:checked]:border-azul-violeta has-[:checked]:bg-muted flex min-h-11 cursor-pointer items-center gap-3 rounded-full border px-4 text-sm"
              >
                <input
                  type="radio"
                  name="motivo-ficha"
                  checked={motivo === v}
                  onChange={() => setMotivo(v as MotivoPerdaOportunidade)}
                  className="accent-[var(--menu-ativo)]"
                />
                {r}
              </label>
            ))}
          </fieldset>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="fantasma" onClick={() => setPerdendo(false)}>
              Cancelar
            </Button>
            <Button
              variant="perigo"
              disabled={!motivo || pendente}
              onClick={() => {
                if (!motivo) return
                setPerdendo(false)
                mudar('perdida', motivo)
              }}
            >
              Marcar como perdida
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
