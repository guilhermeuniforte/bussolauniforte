'use client'

import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { excluirItem, type ItemFicha } from '../acoes'

export function BotaoExcluirItem({
  item,
  clienteId,
  id,
  nome,
  texto = 'Excluir',
}: {
  item: ItemFicha
  clienteId: string
  id: string
  nome: string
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
      descricao="A exclusão fica registrada no histórico do cliente."
      textoConfirmar={texto}
      aoConfirmar={async () => {
        const r = await excluirItem(item, clienteId, id)
        if (r.erro) toast.error(r.erro)
        else toast.success('Excluído.')
      }}
    />
  )
}
