import * as React from 'react'
import { cn } from '@/lib/utils'

export type TomStatus = 'ok' | 'atencao' | 'erro' | 'neutro' | 'destaque'

const tons: Record<TomStatus, { fundo: string; ponto: string }> = {
  ok: { fundo: 'bg-status-ok/12 text-status-ok', ponto: 'bg-status-ok' },
  atencao: { fundo: 'bg-status-atencao/15 text-status-atencao', ponto: 'bg-status-atencao' },
  erro: { fundo: 'bg-status-erro/12 text-status-erro', ponto: 'bg-status-erro' },
  neutro: { fundo: 'bg-muted text-muted-foreground', ponto: 'bg-muted-foreground' },
  destaque: { fundo: 'bg-laranja/12 text-laranja', ponto: 'bg-laranja' },
}

/** Status em pílula com pontinho colorido (verde pago/renovado, amarelo a vencer, vermelho atrasado). */
export function Badge({
  tom = 'neutro',
  className,
  children,
  ...props
}: React.ComponentProps<'span'> & { tom?: TomStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap',
        tons[tom].fundo,
        className,
      )}
      {...props}
    >
      <span className={cn('size-1.5 rounded-full', tons[tom].ponto)} aria-hidden />
      {children}
    </span>
  )
}
