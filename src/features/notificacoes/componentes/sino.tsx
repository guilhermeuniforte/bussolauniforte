'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, Settings2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { listarNotificacoes, marcarLidas, type ItemNotificacao } from '../acoes'
import { quandoFoi } from '../esquemas'

const INTERVALO = 60_000

/** Sino do cabeçalho: contador de não lidas e os últimos avisos. Atualiza a cada minuto. */
export function Sino({ classeBotao }: { classeBotao: string }) {
  const router = useRouter()
  const [itens, setItens] = useState<ItemNotificacao[]>([])
  const [naoLidas, setNaoLidas] = useState(0)
  const [carregado, setCarregado] = useState(false)
  const [, iniciar] = useTransition()

  const carregar = useCallback(async () => {
    try {
      const r = await listarNotificacoes(10)
      setItens(r.itens)
      setNaoLidas(r.naoLidas)
    } catch {
      // sem conexão: mantém o que já tinha
    } finally {
      setCarregado(true)
    }
  }, [])

  useEffect(() => {
    const primeira = setTimeout(carregar, 0)
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') carregar()
    }, INTERVALO)
    const aoVoltar = () => document.visibilityState === 'visible' && carregar()
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      clearTimeout(primeira)
      clearInterval(id)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [carregar])

  function abrir(n: ItemNotificacao) {
    if (!n.lida) {
      setItens((a) => a.map((x) => (x.id === n.id ? { ...x, lida: true } : x)))
      setNaoLidas((c) => Math.max(0, c - 1))
      iniciar(async () => {
        await marcarLidas([n.id])
      })
    }
    if (n.link) router.push(n.link)
  }

  const rotulo = naoLidas
    ? `Notificações: ${naoLidas} não lida${naoLidas > 1 ? 's' : ''}`
    : 'Notificações'

  return (
    <DropdownMenu onOpenChange={(a) => a && carregar()}>
      <DropdownMenuTrigger className={classeBotao} aria-label={rotulo}>
        <Bell className="size-5" />
        {naoLidas > 0 && (
          <span
            className="bg-laranja absolute -top-0.5 -right-0.5 flex min-w-5 items-center justify-center rounded-full px-1 text-[0.6875rem] leading-5 font-semibold text-white"
            aria-hidden
            data-testid="contador-notificacoes"
          >
            {naoLidas > 99 ? '99+' : naoLidas}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
          <DropdownMenuLabel className="p-0 font-semibold">Notificações</DropdownMenuLabel>
          {naoLidas > 0 && (
            <button
              type="button"
              className="text-azul-violeta flex items-center gap-1 text-xs font-medium hover:underline"
              onClick={() => {
                setItens((a) => a.map((x) => ({ ...x, lida: true })))
                setNaoLidas(0)
                iniciar(async () => {
                  await marcarLidas()
                })
              }}
            >
              <CheckCheck className="size-3.5" aria-hidden /> Marcar todas como lidas
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-[60dvh] overflow-y-auto">
          {carregado && itens.length === 0 && (
            <p className="text-muted-foreground px-3 py-8 text-center text-sm">
              Nenhuma notificação por enquanto.
            </p>
          )}
          {itens.map((n) => (
            <DropdownMenuItem
              key={n.id}
              onSelect={() => abrir(n)}
              className="flex items-start gap-3 rounded-none px-3 py-3"
            >
              <span
                className={cn(
                  'mt-1.5 size-2 shrink-0 rounded-full',
                  n.lida ? 'bg-transparent' : 'bg-laranja',
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm', !n.lida && 'font-semibold')}>
                  {n.titulo}
                  {!n.lida && <span className="sr-only"> (não lida)</span>}
                </span>
                {n.mensagem && (
                  <span className="text-muted-foreground block truncate text-xs">{n.mensagem}</span>
                )}
                <span className="text-muted-foreground block text-[0.6875rem]">
                  {quandoFoi(n.criado_em)}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="flex items-center justify-between gap-2 p-2">
          <DropdownMenuItem asChild className="flex-1 justify-center">
            <Link href="/notificacoes">Ver todas</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="flex-1 justify-center">
            <Link href="/notificacoes/preferencias">
              <Settings2 /> Preferências
            </Link>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
