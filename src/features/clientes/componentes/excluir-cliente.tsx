'use client'

import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { excluirCliente } from '../acoes'

export function ExcluirCliente({ id, nome }: { id: string; nome: string }) {
  const router = useRouter()
  return (
    <ConfirmarAcao
      gatilho={
        <Button variant="perigo">
          <Trash2 aria-hidden /> Excluir
        </Button>
      }
      titulo={`Excluir ${nome}?`}
      descricao="Some o cadastro, os contatos, os bens, os vínculos e as anotações. Não dá para desfazer. Para só tirar da lista, mude a situação para Inativo."
      textoConfirmar="Excluir cliente"
      aoConfirmar={async () => {
        const r = await excluirCliente(id)
        if (r.erro) return void toast.error(r.erro)
        toast.success('Cliente excluído.')
        router.push('/clientes')
      }}
    />
  )
}
