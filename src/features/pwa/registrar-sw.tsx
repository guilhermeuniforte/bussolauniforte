'use client'

import { useEffect } from 'react'

/** Registra o service worker em produção (Vercel). Em desenvolvimento não registra, para não atrapalhar. */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Sem service worker o sistema funciona normalmente; só perde a tela offline.
    })
  }, [])
  return null
}
