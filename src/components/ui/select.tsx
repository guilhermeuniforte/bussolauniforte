import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Seleção nativa estilizada (no celular abre o seletor do próprio aparelho). */
export function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select
        className={cn(
          'rounded-campo border-border bg-background text-foreground focus-visible:ring-azul-violeta flex min-h-11 w-full appearance-none border py-2 pr-10 pl-4 text-base focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 md:text-sm',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="text-muted-foreground pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
        aria-hidden
      />
    </div>
  )
}
