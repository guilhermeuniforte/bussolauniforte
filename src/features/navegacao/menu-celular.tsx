'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Menu } from 'lucide-react'
import { Marca } from '@/components/marca'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ListaMenu } from './lista-menu'

/** Celular (até 767 px): botão ☰ no cabeçalho que abre o menu completo na lateral. */
export function MenuCelular({ classeBotao }: { classeBotao: string }) {
  const [aberto, setAberto] = useState(false)
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger className={`${classeBotao} md:hidden`} aria-label="Abrir menu">
        <Menu className="size-5" aria-hidden />
      </DialogTrigger>
      <DialogContent
        lado="esquerda"
        className="bg-menu flex flex-col gap-5 px-3 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
      >
        <DialogTitle className="sr-only">Menu</DialogTitle>
        <Link href="/" onClick={() => setAberto(false)} aria-label="Início" className="px-2">
          <Marca tamanho={36} />
        </Link>
        <ListaMenu aoNavegar={() => setAberto(false)} />
      </DialogContent>
    </Dialog>
  )
}
