'use client'

import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'

export function BotaoExcluirParte({
  nome,
  aoExcluir,
  texto = 'Excluir',
}: {
  nome: string
  aoExcluir: () => Promise<{ ok?: boolean; erro?: string }>
  texto?: string
}) {
  return (
    <ConfirmarAcao
      gatilho={
        <Button type="button" size="sm" variant="fantasma" aria-label={`${texto} ${nome}`}>
          <Trash2 aria-hidden />
        </Button>
      }
      titulo={`${texto} "${nome}"?`}
      descricao="Fica registrado no histórico da apólice."
      textoConfirmar={texto}
      aoConfirmar={async () => {
        const r = await aoExcluir()
        if (r.erro) toast.error(r.erro)
        else toast.success('Excluído.')
      }}
    />
  )
}
