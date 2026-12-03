'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { excluirApolice } from '../acoes'

export function AcoesApolice({
  id,
  ehAdmin,
  podeRenovar,
}: {
  id: string
  ehAdmin: boolean
  podeRenovar: boolean
}) {
  const router = useRouter()
  return (
    <div className="flex flex-wrap gap-2">
      {ehAdmin && (
        <ConfirmarAcao
          gatilho={
            <Button variant="perigo">
              <Trash2 aria-hidden /> Excluir
            </Button>
          }
          titulo="Excluir esta apólice?"
          descricao="Some a apólice com itens, coberturas, endossos e averbações. Para encerrar uma apólice normalmente, use um endosso de cancelamento."
          textoConfirmar="Excluir apólice"
          aoConfirmar={async () => {
            const r = await excluirApolice(id)
            if (r.erro) return void toast.error(r.erro)
            toast.success('Apólice excluída.')
            router.push('/apolices')
          }}
        />
      )}
      {podeRenovar && (
        <Button asChild variant="contorno">
          <Link href={`/apolices/nova?renovar=${id}`}>
            <RefreshCw aria-hidden /> Renovar
          </Link>
        </Button>
      )}
      <Button asChild variant="contorno">
        <Link href={`/apolices/${id}/editar`}>
          <Pencil aria-hidden /> Editar
        </Link>
      </Button>
    </div>
  )
}
