'use client'

import { useTransition } from 'react'
import { CheckCircle2, Circle, ExternalLink, Hourglass, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { formatarDataHora } from '@/lib/formatadores'
import { AGUARDANDO_EMISSAO, ETAPAS_JORNADA, ORDEM_JORNADA, etapaAtual } from '../etapas'
import { desmarcarEtapa, marcarEtapa } from '../acoes'

export type EtapaRegistrada = {
  id: string
  etapa: string
  quando: string
  email_assunto: string | null
  email_link: string | null
  origem: string
}

const ORIGEM: Record<string, string> = {
  email: 'pelo e-mail',
  manual: 'marcado à mão',
  sistema: 'pelo Bússola',
}

/** Linha do tempo do fluxo do seguro do cliente (Módulo 41). */
export function FluxoCliente({
  clienteId,
  etapas,
}: {
  clienteId: string
  etapas: EtapaRegistrada[]
}) {
  const [pendente, iniciar] = useTransition()
  const porEtapa = new Map(etapas.map((e) => [e.etapa, e]))
  const atual = etapaAtual(etapas.map((e) => e.etapa))

  const agir = (fn: () => Promise<{ ok?: boolean; erro?: string }>) =>
    iniciar(async () => {
      const r = await fn()
      if (r.erro) toast.error(r.erro)
    })

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Etapa atual: <strong className="text-foreground">{atual.rotulo}</strong>. As etapas são
        marcadas sozinhas pelos e-mails (cotação, propostas, fechamento, efetivação, emissão, envio
        ao segurado, averbações e faturas). Se faltar alguma, marque à mão.
      </p>
      <ol className="space-y-0">
        {ORDEM_JORNADA.map((etapa, i) => {
          const feita = porEtapa.get(etapa)
          const aguardando = etapa === 'emitida' && !feita && atual.etapa === 'efetivada'
          return (
            <li key={etapa} className="flex gap-3">
              <div className="flex flex-col items-center">
                {feita ? (
                  <CheckCircle2 className="text-primary size-5" aria-hidden />
                ) : aguardando ? (
                  <Hourglass className="size-5 text-amber-600" aria-hidden />
                ) : (
                  <Circle className="text-muted-foreground size-5" aria-hidden />
                )}
                {i < ORDEM_JORNADA.length - 1 && <span className="bg-border my-1 w-px flex-1" />}
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2 pb-4">
                <div className="min-w-0">
                  <p className={feita ? 'font-medium' : 'text-muted-foreground'}>
                    {aguardando
                      ? `${AGUARDANDO_EMISSAO} (${ETAPAS_JORNADA[etapa]})`
                      : ETAPAS_JORNADA[etapa]}
                  </p>
                  {feita && (
                    <p className="text-muted-foreground text-xs">
                      {formatarDataHora(feita.quando)} · {ORIGEM[feita.origem] ?? feita.origem}
                      {feita.email_assunto && feita.origem !== 'manual'
                        ? ` · ${feita.email_assunto}`
                        : ''}
                      {feita.email_link && (
                        <a
                          href={feita.email_link}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary ml-1 inline-flex items-center gap-0.5 underline"
                        >
                          abrir e-mail <ExternalLink className="size-3" aria-hidden />
                        </a>
                      )}
                    </p>
                  )}
                </div>
                {!feita ? (
                  <Button
                    size="sm"
                    variant="contorno"
                    disabled={pendente}
                    onClick={() => agir(() => marcarEtapa(clienteId, etapa))}
                  >
                    Marcar
                  </Button>
                ) : feita.origem === 'manual' ? (
                  <Button
                    size="sm"
                    variant="fantasma"
                    disabled={pendente}
                    onClick={() => agir(() => desmarcarEtapa(clienteId, feita.id))}
                  >
                    <Undo2 aria-hidden /> Desfazer
                  </Button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
