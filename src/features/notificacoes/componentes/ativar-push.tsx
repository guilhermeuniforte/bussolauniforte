'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BellOff, BellRing, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { enviarTeste, removerAparelho } from '../acoes'
import { ativarNoAparelho, situacaoPush, type Situacao } from '../push-cliente'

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
    situacaoPush()
      .catch((): Situacao => 'sem-suporte')
      .then((s) => !cancelado && setSituacao(s))
    return () => {
      cancelado = true
    }
  }, [])

  function ativar() {
    iniciar(async () => {
      const r = await ativarNoAparelho()
      setSituacao(r.situacao)
      if (r.erro) toast.error(r.erro)
      if (r.situacao === 'ativado') {
        toast.success('Notificações ativadas neste aparelho.')
        router.refresh()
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
