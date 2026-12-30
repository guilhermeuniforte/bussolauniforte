'use client'

import { useEffect, useRef } from 'react'
import { Bookmark } from 'lucide-react'

/**
 * Link "Atualizar do SAC" para arrastar para a barra de favoritos. O React não aceita href com
 * "javascript:", então o endereço é posto direto no elemento depois de montar.
 */
export function FavoritoSac() {
  const link = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    const origem = window.location.origin
    const codigo = `(function(){var s=document.createElement('script');s.src='${origem}/sac/atualizar.js?v='+Date.now();document.body.appendChild(s)})()`
    link.current?.setAttribute('href', `javascript:${codigo}`)
  }, [])
  return (
    <a
      ref={link}
      onClick={(e) => e.preventDefault()}
      draggable
      className="bg-marinho inline-flex min-h-11 cursor-grab items-center gap-2 rounded-full px-5 text-sm font-semibold text-white"
    >
      <Bookmark className="size-4" aria-hidden />
      Atualizar do SAC
    </a>
  )
}
