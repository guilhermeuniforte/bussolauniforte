import * as React from 'react'
import { cn } from '@/lib/utils'

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'rounded-campo border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-azul-violeta aria-invalid:border-status-erro flex min-h-24 w-full border px-4 py-3 text-base focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  )
}
