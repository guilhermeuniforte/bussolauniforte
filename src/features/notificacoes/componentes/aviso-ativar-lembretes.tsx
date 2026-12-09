'use client'

import { useEffect, useState, useTransition } from 'react'
import { BellRing, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { appInstalado, ativarNoAparelho, situacaoPush, type Situacao } from '../push-cliente'

const CHAVE = 'bussola:aviso-lembretes-fechado'

function lerFechado() {
  try {
    return localStorage.getItem(CHAVE) === '1'
  } catch {
    return false
  }
}

/**
 * No Início: quem usa a Bússola como app (instalada) e ainda não ligou as notificações vê o convite
 * para ativar os lembretes. No iPhone sem o app instalado, explica como instalar.
 */
export function AvisoAtivarLembretes() {
  const [situacao, setSituacao] = useState<Situacao | null>(null)
  const [ocupado, iniciar] = useTransition()

  useEffect(() => {
    let cancelado = false
    if (lerFechado()) return
    situacaoPush()
      .then((s) => {
        if (cancelado) return
        const mostrar = s === 'instalar-iphone' || (s === 'desativado' && appInstalado())
        setSituacao(mostrar ? s : null)
      })
      .catch(() => undefined)
    return () => {
      cancelado = true
    }
  }, [])

  if (!situacao) return null

  function fechar() {
    try {
      localStorage.setItem(CHAVE, '1')
    } catch {
      // sem armazenamento: só some nesta visita
    }
    setSituacao(null)
  }

  function ativar() {
    iniciar(async () => {
      const r = await ativarNoAparelho()
      if (r.erro) toast.error(r.erro)
      if (r.situacao === 'ativado') {
        toast.success('Pronto: os lembretes das reuniões vão chegar neste aparelho.')
        setSituacao(null)
      } else if (r.situacao === 'bloqueado') {
        toast.error(
          'As notificações estão bloqueadas para a Bússola. Libere nas configurações do aparelho.',
        )
      }
    })
  }

  return (
    <section
      aria-label="Lembretes neste aparelho"
      className="bg-card flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
    >
      <BellRing aria-hidden className="text-primary size-6 shrink-0" />
      <div className="flex-1 text-sm">
        {situacao === 'instalar-iphone' ? (
          <>
            <p className="font-medium">Quer receber os lembretes das reuniões no iPhone?</p>
            <p className="text-muted-foreground">
              Instale o app: no Safari, toque em Compartilhar → “Adicionar à Tela de Início” (iOS
              16.4 ou mais novo), abra a Bússola por lá e ative os lembretes.
            </p>
          </>
        ) : (
          <>
            <p className="font-medium">Receba os lembretes das reuniões neste aparelho</p>
            <p className="text-muted-foreground">
              O aviso chega no horário do lembrete marcado na reunião (também as do Outlook).
            </p>
          </>
        )}
      </div>
      <div className="flex gap-2">
        {situacao === 'desativado' && (
          <Button onClick={ativar} disabled={ocupado}>
            <BellRing aria-hidden /> Ativar lembretes neste aparelho
          </Button>
        )}
        <Button variant="fantasma" size="sm" onClick={fechar} aria-label="Fechar aviso">
          <X aria-hidden />
        </Button>
      </div>
    </section>
  )
}
