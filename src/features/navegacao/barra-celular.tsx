'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { ATALHOS_CELULAR, itemAtivo, TODOS_ITENS } from './itens'
import { ListaMenu } from './lista-menu'

/** Barra inferior do celular: 4 atalhos e "Mais", que abre o menu completo numa gaveta. */
export function BarraCelular() {
  const caminho = usePathname()
  const [aberto, setAberto] = useState(false)
  const atalhos = ATALHOS_CELULAR.map((h) => TODOS_ITENS.find((i) => i.href === h)!)

  return (
    <nav
      aria-label="Atalhos"
      className="border-border bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {atalhos.map((item) => {
          const Icone = item.icone
          const ativo = itemAtivo(item.href, caminho)
          const conteudo = (
            <>
              <span
                className={cn(
                  'flex h-8 w-14 items-center justify-center rounded-full transition-colors',
                  ativo && 'bg-menu-ativo text-menu-ativo-texto',
                )}
              >
                <Icone className="size-5" aria-hidden />
              </span>
              <span className="max-w-full truncate px-1">{item.rotulo}</span>
            </>
          )
          const classe =
            'flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium'
          return (
            <li key={item.href}>
              {item.emBreveModulo ? (
                <span aria-disabled="true" className={cn(classe, 'text-muted-foreground/60')}>
                  {conteudo}
                  <span className="sr-only">(em breve)</span>
                </span>
              ) : (
                <Link
                  href={item.href}
                  aria-current={ativo ? 'page' : undefined}
                  className={cn(classe, ativo ? 'text-foreground' : 'text-muted-foreground')}
                >
                  {conteudo}
                </Link>
              )}
            </li>
          )
        })}
        <li>
          <Dialog open={aberto} onOpenChange={setAberto}>
            <DialogTrigger className="text-muted-foreground flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium">
              <span className="flex h-8 w-14 items-center justify-center rounded-full">
                <Menu className="size-5" aria-hidden />
              </span>
              Mais
            </DialogTrigger>
            <DialogContent lado="baixo" className="px-4 pt-6">
              <DialogTitle className="mb-4 px-2">Menu</DialogTitle>
              <ListaMenu aoNavegar={() => setAberto(false)} />
            </DialogContent>
          </Dialog>
        </li>
      </ul>
    </nav>
  )
}
