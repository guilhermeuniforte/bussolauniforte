'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Play } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { rodarRotinaAgora } from '../acoes'

/** Só para o admin: roda a rotina diária na hora (ela já roda sozinha às 7h). */
export function BotaoRodarRotina() {
  const [rodando, iniciar] = useTransition()
  const router = useRouter()
  return (
    <Button
      variant="contorno"
      size="sm"
      disabled={rodando}
      onClick={() =>
        iniciar(async () => {
          const r = await rodarRotinaAgora()
          if (r.erro) toast.error(r.erro)
          else {
            toast.success(`Rotina concluída: ${r.resumo}`)
            router.refresh()
          }
        })
      }
    >
      <Play aria-hidden /> {rodando ? 'Rodando…' : 'Rodar a rotina agora'}
    </Button>
  )
}
