'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

/** Relógio da TV e atualização automática dos números a cada 5 minutos. */
export function AtualizarTv({ minutos = 5 }: { minutos?: number }) {
  const router = useRouter()
  const [agora, setAgora] = useState<Date | null>(null)
  useEffect(() => {
    const relogio = setInterval(() => setAgora(new Date()), 1000)
    const atualizar = setInterval(() => router.refresh(), minutos * 60_000)
    return () => {
      clearInterval(relogio)
      clearInterval(atualizar)
    }
  }, [router, minutos])
  if (!agora) return <span className="tabular-nums">--:--</span>
  return (
    <span className="tabular-nums" suppressHydrationWarning>
      {new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      }).format(agora)}
    </span>
  )
}
