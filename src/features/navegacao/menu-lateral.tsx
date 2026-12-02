'use client'

import { useState } from 'react'
import Link from 'next/link'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Marca } from '@/components/marca'
import { cn } from '@/lib/utils'
import { ListaMenu } from './lista-menu'

export const COOKIE_MENU = 'bussola-menu'

/**
 * Menu lateral (tablet e notebook). No tablet fica sempre só com ícones; no notebook
 * (≥ 1280 px) o usuário recolhe ou expande, e a escolha fica salva no aparelho.
 */
export function MenuLateral({ recolhidoInicial }: { recolhidoInicial: boolean }) {
  const [recolhido, setRecolhido] = useState(recolhidoInicial)

  function alternar() {
    const novo = !recolhido
    setRecolhido(novo)
    document.cookie = `${COOKIE_MENU}=${novo ? 'recolhido' : 'aberto'}; path=/; max-age=31536000; samesite=lax`
  }

  return (
    <aside
      className={cn(
        'border-border bg-menu sticky top-0 hidden h-dvh shrink-0 flex-col gap-6 border-r px-3 py-5 md:flex',
        recolhido ? 'w-20' : 'w-20 xl:w-72',
      )}
    >
      <div
        className={cn(
          'flex items-center',
          recolhido ? 'justify-center' : 'justify-center xl:justify-between xl:px-2',
        )}
      >
        <Link
          href="/"
          aria-label="Início"
          className="focus-visible:ring-azul-violeta rounded-xl focus-visible:ring-2 focus-visible:outline-none"
        >
          <Marca tamanho={40} comNome={false} className={cn(!recolhido && 'xl:hidden')} />
          <Marca tamanho={36} className={cn('hidden', !recolhido && 'xl:inline-flex')} />
        </Link>
      </div>

      {/* Tablet: sempre compacto */}
      <div className="flex flex-1 flex-col overflow-y-auto xl:hidden">
        <ListaMenu compacto />
      </div>
      {/* Notebook: conforme a escolha do usuário */}
      <div className="hidden flex-1 flex-col overflow-y-auto xl:flex">
        <ListaMenu compacto={recolhido} />
      </div>

      <button
        type="button"
        onClick={alternar}
        aria-label={recolhido ? 'Expandir menu' : 'Recolher menu'}
        className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-azul-violeta hidden min-h-11 items-center justify-center gap-2 rounded-full text-sm focus-visible:ring-2 focus-visible:outline-none xl:flex"
      >
        {recolhido ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
        {!recolhido && <span>Recolher menu</span>}
      </button>
    </aside>
  )
}
