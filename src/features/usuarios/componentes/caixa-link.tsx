'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Mostra um link gerado pelo admin, com botão de copiar e orientação de envio. */
export function CaixaLink({
  link,
  para,
  tipo,
}: {
  link: string
  para?: string
  tipo: 'convite' | 'senha'
}) {
  const [copiado, setCopiado] = useState(false)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      // Sem permissão de área de transferência: o usuário copia o texto à mão.
    }
  }

  return (
    <div
      className="rounded-campo border-status-ok/40 bg-status-ok/10 space-y-2 border p-4"
      role="status"
    >
      <p className="text-foreground text-sm font-medium">
        {tipo === 'convite' ? 'Convite gerado' : 'Link de senha gerado'}
        {para ? ` para ${para}` : ''}. Envie este link para a pessoa (WhatsApp ou e-mail):
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          value={link}
          aria-label="Link para enviar"
          onFocus={(e) => e.currentTarget.select()}
          className="rounded-campo border-border bg-background min-h-11 w-full min-w-0 border px-3 font-mono text-xs"
        />
        <Button type="button" variant="secundario" onClick={copiar}>
          {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copiado ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        O link vale por tempo limitado e só funciona uma vez. Se expirar, gere outro.
      </p>
    </div>
  )
}
