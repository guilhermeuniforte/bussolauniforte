'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BellOff, BellRing, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { chavePublicaPush, enviarTeste, registrarAparelho, removerAparelho } from '../acoes'
import { nomeAparelho } from '../esquemas'

type Situacao =
  'verificando' | 'sem-suporte' | 'instalar-iphone' | 'bloqueado' | 'desativado' | 'ativado'

function chaveParaBytes(base64: string) {
  const preenchido = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const bruto = atob(preenchido)
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0))
}

async function registro() {
  return (
    (await navigator.serviceWorker.getRegistration('/')) ??
    (await navigator.serviceWorker.register('/sw.js', { scope: '/' }))
  )
}

/**
 * "Ativar notificações neste aparelho". A permissão do navegador só é pedida aqui, quando a
 * pessoa toca no botão — nunca ao abrir o app.
 */
export function AtivarPush() {
  const router = useRouter()
  const [situacao, setSituacao] = useState<Situacao>('verificando')
  const [ocupado, iniciar] = useTransition()

  useEffect(() => {
    let cancelado = false
    async function verificar(): Promise<Situacao> {
      const suporta =
        'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
      const instalado =
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
      if (!suporta) return ios && !instalado ? 'instalar-iphone' : 'sem-suporte'
      if (Notification.permission === 'denied') return 'bloqueado'
      const reg = await navigator.serviceWorker.getRegistration('/')
      const inscricao = await reg?.pushManager.getSubscription()
      return inscricao && Notification.permission === 'granted' ? 'ativado' : 'desativado'
    }
    verificar()
      .catch((): Situacao => 'sem-suporte')
      .then((s) => !cancelado && setSituacao(s))
    return () => {
      cancelado = true
    }
  }, [])

  function ativar() {
    iniciar(async () => {
      try {
        const chave = await chavePublicaPush()
        if (!chave) {
          toast.error('O envio de notificações ainda não está configurado neste ambiente.')
          return
        }
        const permissao = await Notification.requestPermission()
        if (permissao !== 'granted') {
          setSituacao(permissao === 'denied' ? 'bloqueado' : 'desativado')
          return
        }
        const reg = await registro()
        await navigator.serviceWorker.ready
        const inscricao =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: chaveParaBytes(chave),
          }))
        const json = inscricao.toJSON()
        const r = await registrarAparelho({
          endpoint: inscricao.endpoint,
          p256dh: json.keys?.p256dh ?? '',
          auth: json.keys?.auth ?? '',
          aparelho: nomeAparelho(navigator.userAgent),
        })
        if (r.erro) {
          toast.error(r.erro)
          return
        }
        setSituacao('ativado')
        toast.success('Notificações ativadas neste aparelho.')
        router.refresh()
      } catch {
        toast.error('Não foi possível ativar neste aparelho.')
      }
    })
  }

  function desativar() {
    iniciar(async () => {
      const reg = await navigator.serviceWorker.getRegistration('/')
      const inscricao = await reg?.pushManager.getSubscription()
      if (inscricao) {
        await removerAparelho({ endpoint: inscricao.endpoint })
        await inscricao.unsubscribe().catch(() => undefined)
      }
      setSituacao('desativado')
      toast.success('Este aparelho não recebe mais notificações.')
      router.refresh()
    })
  }

  function testar() {
    iniciar(async () => {
      const r = await enviarTeste()
      if (r.erro) toast.error(r.erro)
      else toast.success(r.aviso)
    })
  }

  return (
    <div className="space-y-3">
      {situacao === 'instalar-iphone' && (
        <Alert tom="info">
          No iPhone, as notificações só funcionam com o app instalado: no Safari, toque em
          Compartilhar → “Adicionar à Tela de Início”, abra a Bússola por lá e volte aqui.
        </Alert>
      )}
      {situacao === 'sem-suporte' && (
        <Alert tom="atencao">
          Este navegador não aceita notificações. Tente o Chrome ou o Edge.
        </Alert>
      )}
      {situacao === 'bloqueado' && (
        <Alert tom="atencao">
          As notificações estão bloqueadas para a Bússola neste navegador. Libere nas configurações
          do site (ícone do cadeado ao lado do endereço) e recarregue a página.
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        {situacao === 'ativado' ? (
          <Button variant="contorno" onClick={desativar} disabled={ocupado}>
            <BellOff aria-hidden /> Desativar neste aparelho
          </Button>
        ) : (
          <Button
            onClick={ativar}
            disabled={ocupado || situacao !== 'desativado'}
            data-testid="ativar-push"
          >
            <BellRing aria-hidden /> Ativar notificações neste aparelho
          </Button>
        )}
        <Button variant="contorno" onClick={testar} disabled={ocupado}>
          <Send aria-hidden /> Enviar notificação de teste
        </Button>
      </div>
      {situacao === 'ativado' && (
        <p className="text-status-ok text-sm">Este aparelho está recebendo notificações.</p>
      )}
    </div>
  )
}
