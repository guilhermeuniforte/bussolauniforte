import Link from 'next/link'
import { Trash2 } from 'lucide-react'
import { EnvioDocumentos, type OpcaoTipo } from './envio-documentos'
import { ListaDocumentos, type LinhaDocumento } from './lista-documentos'

/** Aba Documentos da ficha do cliente: envio + lista. */
export function DocumentosCliente({
  clienteId,
  documentos,
  tipos,
  ehAdmin,
}: {
  clienteId: string
  documentos: LinhaDocumento[]
  tipos: OpcaoTipo[]
  ehAdmin: boolean
}) {
  return (
    <div className="space-y-4">
      <EnvioDocumentos clienteId={clienteId} tipos={tipos} />
      <ListaDocumentos
        documentos={documentos}
        tipos={tipos}
        ehAdmin={ehAdmin}
        vazio={{
          titulo: 'Nenhum documento ainda',
          descricao:
            'Arraste apólices, CNH, CRLV, contratos e outros arquivos para o quadro acima.',
        }}
      />
      <Link
        href={`/documentos?cliente=${clienteId}&situacao=lixeira`}
        className="text-muted-foreground inline-flex items-center gap-1.5 text-xs hover:underline"
      >
        <Trash2 className="size-3.5" aria-hidden /> Ver a lixeira deste cliente
      </Link>
    </div>
  )
}
