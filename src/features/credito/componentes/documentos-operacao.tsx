'use client'

import { FileText } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { urlDocumento } from '@/features/documentos/acoes'
import { EnvioDocumentos, type OpcaoTipo } from '@/features/documentos/componentes/envio-documentos'

type Doc = {
  id: string
  nome: string
  versao_atual: number
  documento_versoes: { id: string; versao: number }[]
}

async function abrir(versaoId: string) {
  // Abre a aba antes do await para o navegador não bloquear como pop-up.
  const aba = window.open('', '_blank')
  const r = await urlDocumento(versaoId)
  if ('url' in r && r.url) {
    if (aba) {
      aba.opener = null
      aba.location.href = r.url
    } else window.location.href = r.url
  } else {
    aba?.close()
    toast.error(r.erro ?? 'Não foi possível abrir.')
  }
}

/** Documentos da operação (simulação, contrato, extrato do consórcio). Ficam também na ficha do cliente. */
export function DocumentosOperacao({
  operacaoId,
  clienteId,
  documentos,
  tipos,
}: {
  operacaoId: string
  clienteId: string
  documentos: Doc[]
  tipos: OpcaoTipo[]
}) {
  return (
    <div className="space-y-4">
      {documentos.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {documentos.map((d) => {
            const v =
              d.documento_versoes.find((x) => x.versao === d.versao_atual) ?? d.documento_versoes[0]
            return (
              <li key={d.id}>
                <Button size="sm" variant="contorno" disabled={!v} onClick={() => v && abrir(v.id)}>
                  <FileText aria-hidden /> {d.nome}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      <EnvioDocumentos clienteId={clienteId} tipos={tipos} operacaoId={operacaoId} />
    </div>
  )
}
