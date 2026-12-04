'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { MOTIVOS_PERDA, type MotivoPerda } from '../esquemas'

/** Pergunta o motivo antes de marcar a renovação como perdida. */
export function DialogoMotivoPerda({
  aberto,
  aoFechar,
  aoConfirmar,
  enviando,
}: {
  aberto: boolean
  aoFechar: () => void
  aoConfirmar: (motivo: MotivoPerda) => void
  enviando?: boolean
}) {
  const [motivo, setMotivo] = useState<MotivoPerda | ''>('')
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent>
        <DialogTitle>Por que a renovação foi perdida?</DialogTitle>
        <DialogDescription>O motivo entra nos indicadores do painel.</DialogDescription>
        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Motivo da perda</legend>
          {Object.entries(MOTIVOS_PERDA).map(([v, r]) => (
            <label
              key={v}
              className="border-border has-[:checked]:border-azul-violeta has-[:checked]:bg-muted flex min-h-11 cursor-pointer items-center gap-3 rounded-full border px-4 text-sm"
            >
              <input
                type="radio"
                name="motivo_perda"
                value={v}
                checked={motivo === v}
                onChange={() => setMotivo(v as MotivoPerda)}
                className="accent-[var(--menu-ativo)]"
              />
              {r}
            </label>
          ))}
        </fieldset>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            disabled={!motivo || enviando}
            onClick={() => motivo && aoConfirmar(motivo)}
            variant="perigo"
          >
            Marcar como perdida
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
