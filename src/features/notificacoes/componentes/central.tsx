'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarDataHora } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { marcarLidas, type ItemNotificacao } from '../acoes'

export function CentralNotificacoes({ itens }: { itens: ItemNotificacao[] }) {
  const router = useRouter()
  const [ocupado, iniciar] = useTransition()
  const naoLidas = itens.filter((n) => !n.lida).length
  if (!itens.length)
    return (
      <EstadoVazio
        icone={Bell}
        titulo="Nenhuma notificação"
        descricao="Avisos de renovação aparecem aqui assim que entram no prazo."
      />
    )
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          {naoLidas ? `${naoLidas} não lida(s)` : 'Tudo lido'}
        </p>
        {naoLidas > 0 && (
          <Button
            variant="contorno"
            size="sm"
            disabled={ocupado}
            onClick={() =>
              iniciar(async () => {
                await marcarLidas()
                router.refresh()
              })
            }
          >
            <CheckCheck aria-hidden /> Marcar todas como lidas
          </Button>
        )}
      </div>
      <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
        {itens.map((n) => {
          const conteudo = (
            <>
              <span
                className={cn(
                  'mt-1.5 size-2 shrink-0 rounded-full',
                  n.lida ? 'bg-transparent' : 'bg-laranja',
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className={cn('block', !n.lida && 'font-semibold')}>
                  {n.titulo}
                  {!n.lida && <span className="sr-only"> (não lida)</span>}
                </span>
                {n.mensagem && (
                  <span className="text-muted-foreground block text-sm">{n.mensagem}</span>
                )}
                <span className="text-muted-foreground block text-xs">
                  {formatarDataHora(n.criado_em)}
                </span>
              </span>
            </>
          )
          return (
            <li key={n.id}>
              {n.link ? (
                <Link
                  href={n.link}
                  onClick={() => !n.lida && marcarLidas([n.id])}
                  className="hover:bg-muted focus-visible:bg-muted flex gap-3 px-4 py-3 focus-visible:outline-none"
                >
                  {conteudo}
                </Link>
              ) : (
                <div className="flex gap-3 px-4 py-3">{conteudo}</div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
