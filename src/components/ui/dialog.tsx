'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

export function DialogContent({
  className,
  children,
  lado = 'centro',
  semFechar = false,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  /** centro = janela; baixo = gaveta que sobe do rodapé (celular); esquerda = gaveta lateral. */
  lado?: 'centro' | 'baixo' | 'esquerda' | 'direita'
  semFechar?: boolean
}) {
  const posicao = {
    centro:
      'top-1/2 left-1/2 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-cartao data-[state=open]:zoom-in-95',
    baixo:
      'inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-cartao pb-[calc(1.5rem+env(safe-area-inset-bottom))] data-[state=open]:slide-in-from-bottom',
    esquerda:
      'inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto data-[state=open]:slide-in-from-left',
    direita:
      'inset-y-0 right-0 w-96 max-w-[92vw] overflow-y-auto data-[state=open]:slide-in-from-right',
  }[lado]

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="bg-sobreposicao data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50" />
      <DialogPrimitive.Content
        className={cn(
          'border-border bg-background text-foreground data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed z-50 border p-6 shadow-xl',
          posicao,
          className,
        )}
        {...props}
      >
        {children}
        {!semFechar && (
          <DialogPrimitive.Close
            className="text-muted-foreground hover:bg-muted focus-visible:ring-azul-violeta absolute top-4 right-4 flex size-9 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
            aria-label="Fechar"
          >
            <X className="size-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-foreground text-lg font-semibold', className)}
      {...props}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}
