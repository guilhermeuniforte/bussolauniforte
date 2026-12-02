'use client'

import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function BotaoTentarDeNovo() {
  return (
    <Button type="button" className="w-full" onClick={() => window.location.reload()}>
      <RefreshCw aria-hidden /> Tentar de novo
    </Button>
  )
}
