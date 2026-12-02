import * as React from 'react'
import { cn } from '@/lib/utils'

type Tom = 'erro' | 'sucesso' | 'atencao' | 'info'

const tons: Record<Tom, string> = {
  erro: 'border-status-erro/40 bg-status-erro/10 text-status-erro',
  sucesso: 'border-status-ok/40 bg-status-ok/10 text-status-ok',
  atencao: 'border-status-atencao/40 bg-status-atencao/10 text-foreground',
  info: 'border-border bg-card text-foreground',
}

export function Alert({
  tom = 'info',
  className,
  ...props
}: React.ComponentProps<'div'> & { tom?: Tom }) {
  return (
    <div
      role={tom === 'erro' ? 'alert' : 'status'}
      className={cn('rounded-campo border px-4 py-3 text-sm', tons[tom], className)}
      {...props}
    />
  )
}
