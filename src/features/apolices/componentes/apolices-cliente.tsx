import Link from 'next/link'
import { FileText, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EstadoVazio } from '@/components/padroes/estados'
import { LinhasApolices, type LinhaApolice } from './lista-apolices'

export function ApolicesCliente({
  clienteId,
  apolices,
}: {
  clienteId: string
  apolices: LinhaApolice[]
}) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button asChild variant="secundario">
          <Link href={`/apolices/nova?cliente=${clienteId}`}>
            <Plus aria-hidden /> Nova apólice
          </Link>
        </Button>
      </div>
      {apolices.length === 0 ? (
        <EstadoVazio
          icone={FileText}
          titulo="Nenhuma apólice"
          descricao="Cadastre a primeira apólice deste cliente."
        />
      ) : (
        <LinhasApolices linhas={apolices} mostrarCliente={false} />
      )}
    </div>
  )
}
