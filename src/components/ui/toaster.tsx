'use client'

import { Toaster as Sonner } from 'sonner'

/** Avisos rápidos (toasts). Use `toast.success('...')` / `toast.error('...')` de 'sonner'. */
export function Toaster() {
  return (
    <Sonner
      position="top-center"
      closeButton
      toastOptions={{
        classNames: {
          toast: '!rounded-campo !border-border !bg-background !text-foreground !font-sans',
          description: '!text-muted-foreground',
        },
      }}
    />
  )
}
