'use client'

import { useEffect, useState } from 'react'
import { Download, MoreVertical, PlusSquare, Share } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/alert'

type EventoInstalar = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
type Plataforma = 'iphone' | 'android' | 'outro'

function detectarPlataforma(): Plataforma {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua) || (ua.includes('Mac') && 'ontouchend' in document))
    return 'iphone'
  if (/Android/i.test(ua)) return 'android'
  return 'outro'
}

function Passo({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="bg-menu-ativo text-menu-ativo-texto flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
        {n}
      </span>
      <span className="pt-0.5">{children}</span>
    </li>
  )
}

/** Instruções de instalação: botão "Instalar app" no Android/Chrome e passo a passo no iPhone. */
export function InstrucoesInstalar() {
  const [plataforma, setPlataforma] = useState<Plataforma>('outro')
  const [evento, setEvento] = useState<EventoInstalar | null>(null)
  const [instalado, setInstalado] = useState(false)

  useEffect(() => {
    // Leitura do navegador só depois de montar (evita diferença com o HTML do servidor).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlataforma(detectarPlataforma())
    setInstalado(window.matchMedia('(display-mode: standalone)').matches)
    const guardar = (e: Event) => {
      e.preventDefault()
      setEvento(e as EventoInstalar)
    }
    const aoInstalar = () => setInstalado(true)
    window.addEventListener('beforeinstallprompt', guardar)
    window.addEventListener('appinstalled', aoInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', guardar)
      window.removeEventListener('appinstalled', aoInstalar)
    }
  }, [])

  if (instalado) {
    return <Alert tom="sucesso">A Bússola já está instalada neste aparelho.</Alert>
  }

  return (
    <div className="space-y-6 text-sm">
      {evento && (
        <Button
          type="button"
          className="w-full"
          onClick={async () => {
            await evento.prompt()
            setEvento(null)
          }}
        >
          <Download aria-hidden /> Instalar app
        </Button>
      )}

      {(plataforma === 'iphone' || plataforma === 'outro') && (
        <section className="space-y-3">
          <h2 className="text-foreground font-semibold">iPhone e iPad (Safari)</h2>
          <ol className="space-y-3">
            <Passo n={1}>Abra a Bússola no Safari.</Passo>
            <Passo n={2}>
              Toque em <Share className="inline size-4" aria-label="Compartilhar" />{' '}
              <strong>Compartilhar</strong>.
            </Passo>
            <Passo n={3}>
              Escolha <PlusSquare className="inline size-4" aria-hidden />{' '}
              <strong>Adicionar à Tela de Início</strong> e confirme.
            </Passo>
          </ol>
          <p className="text-muted-foreground text-xs">
            As notificações no iPhone só funcionam com o app adicionado à Tela de Início (iOS 16.4
            ou mais novo).
          </p>
        </section>
      )}

      {(plataforma === 'android' || plataforma === 'outro') && (
        <section className="space-y-3">
          <h2 className="text-foreground font-semibold">Android e computador (Chrome ou Edge)</h2>
          <ol className="space-y-3">
            <Passo n={1}>
              Toque no botão <strong>Instalar app</strong> acima, se aparecer.
            </Passo>
            <Passo n={2}>
              Se não aparecer, abra o menu <MoreVertical className="inline size-4" aria-hidden /> do
              navegador e escolha <strong>Instalar app</strong> ou{' '}
              <strong>Adicionar à tela inicial</strong>.
            </Passo>
          </ol>
        </section>
      )}
    </div>
  )
}
