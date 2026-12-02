import * as React from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'rounded-campo border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-azul-violeta aria-invalid:border-status-erro flex min-h-11 w-full border px-4 py-2 text-base focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  )
}
