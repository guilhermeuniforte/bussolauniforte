'use client'

import { useEffect } from 'react'
import { aplicarTema, COOKIE_TEMA, gravarCookieTema, type Tema } from './tema'

/**
 * Mantém o tema do aparelho igual ao do perfil e acompanha a troca claro/escuro do sistema
 * quando a escolha é "Automático". Não desenha nada.
 */
export function SincronizarTema({ tema }: { tema: Tema }) {
  useEffect(() => {
    const atual = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_TEMA}=([^;]+)`))?.[1]
    if (atual !== tema) gravarCookieTema(tema)
    aplicarTema(tema)

    if (tema !== 'automatico') return
    const consulta = window.matchMedia('(prefers-color-scheme: dark)')
    const aoMudar = () => aplicarTema('automatico')
    consulta.addEventListener('change', aoMudar)
    return () => consulta.removeEventListener('change', aoMudar)
  }, [tema])

  return null
}
