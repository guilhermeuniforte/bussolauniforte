'use client'

import { useState, useTransition } from 'react'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { Button } from '@/components/ui/button'

/**
 * Confirmação para ações destrutivas ou irreversíveis.
 * O botão de confirmar diz exatamente o que vai acontecer (ex.: "Excluir documento").
 */
export function ConfirmarAcao({
  gatilho,
  titulo,
  descricao,
  textoConfirmar,
  perigo = true,
  aoConfirmar,
}: {
  gatilho: React.ReactNode
  titulo: string
  descricao: string
  textoConfirmar: string
  perigo?: boolean
  aoConfirmar: () => void | Promise<void>
}) {
  const [aberto, setAberto] = useState(false)
  const [pendente, iniciar] = useTransition()

  return (
    <AlertDialog.Root open={aberto} onOpenChange={setAberto}>
      <AlertDialog.Trigger asChild>{gatilho}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="bg-sobreposicao fixed inset-0 z-50" />
        <AlertDialog.Content className="rounded-cartao border-border bg-background text-foreground fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 border p-6 shadow-xl">
          <AlertDialog.Title className="text-lg font-semibold">{titulo}</AlertDialog.Title>
          <AlertDialog.Description className="text-muted-foreground mt-2 text-sm">
            {descricao}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="contorno">Cancelar</Button>
            </AlertDialog.Cancel>
            <Button
              variant={perigo ? 'perigo' : 'default'}
              disabled={pendente}
              onClick={() =>
                iniciar(async () => {
                  await aoConfirmar()
                  setAberto(false)
                })
              }
            >
              {pendente ? 'Aguarde…' : textoConfirmar}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
