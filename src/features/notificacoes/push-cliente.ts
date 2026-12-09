import { chavePublicaPush, registrarAparelho } from './acoes'
import { nomeAparelho } from './esquemas'

export type Situacao =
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

/** App instalado (tela inicial / app do computador). */
export function appInstalado() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** Em que pé estão as notificações neste aparelho. */
export async function situacaoPush(): Promise<Situacao> {
  const suporta =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  if (!suporta) return ios && !appInstalado() ? 'instalar-iphone' : 'sem-suporte'
  if (Notification.permission === 'denied') return 'bloqueado'
  const reg = await navigator.serviceWorker.getRegistration('/')
  const inscricao = await reg?.pushManager.getSubscription()
  return inscricao && Notification.permission === 'granted' ? 'ativado' : 'desativado'
}

/**
 * Pede a permissão (só quando a pessoa toca no botão), inscreve o aparelho e grava a inscrição.
 */
export async function ativarNoAparelho(): Promise<{ situacao: Situacao; erro?: string }> {
  try {
    const chave = await chavePublicaPush()
    if (!chave) {
      return {
        situacao: 'desativado',
        erro: 'O envio de notificações ainda não está configurado neste ambiente.',
      }
    }
    const permissao = await Notification.requestPermission()
    if (permissao !== 'granted') {
      return { situacao: permissao === 'denied' ? 'bloqueado' : 'desativado' }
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
    if (r.erro) return { situacao: 'desativado', erro: r.erro }
    return { situacao: 'ativado' }
  } catch {
    return { situacao: 'desativado', erro: 'Não foi possível ativar neste aparelho.' }
  }
}
