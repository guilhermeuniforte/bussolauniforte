'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Play, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { desfazerImportacao, rodarRotinaFinanceiro } from '../acoes'

export function BotaoRotinaFinanceiro() {
  const router = useRouter()
  const [rodando, iniciar] = useTransition()
  return (
    <Button
      variant="contorno"
      size="sm"
      disabled={rodando}
      onClick={() =>
        iniciar(async () => {
          const r = await rodarRotinaFinanceiro()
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

export function BotaoDesfazerImportacao({ id }: { id: string }) {
  const router = useRouter()
  return (
    <ConfirmarAcao
      titulo="Desfazer esta importação?"
      descricao="Os recebimentos lançados por este arquivo são retirados e as comissões voltam a ‘prevista’. O registro da importação continua no histórico."
      textoConfirmar="Desfazer importação"
      aoConfirmar={async () => {
        const r = await desfazerImportacao(id)
        if (r.erro) toast.error(r.erro)
        else {
          toast.success('Importação desfeita.')
          router.refresh()
        }
      }}
      gatilho={
        <Button variant="contorno" size="sm">
          <Undo2 aria-hidden /> Desfazer importação
        </Button>
      }
    />
  )
}
