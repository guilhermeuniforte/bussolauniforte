import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

/** Título da página com voltar (opcional), descrição e ações no canto (ex.: Filtrar, Exportar, Novo). */
export function CabecalhoPagina({
  titulo,
  descricao,
  voltarPara,
  acoes,
}: {
  titulo: string
  descricao?: string
  voltarPara?: string
  acoes?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-3">
        {voltarPara && (
          <Link
            href={voltarPara}
            aria-label="Voltar"
            className="border-border hover:bg-muted mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full border"
          >
            <ArrowLeft className="size-4" />
          </Link>
        )}
        <div>
          <h1 className="text-estrutura text-2xl font-semibold sm:text-3xl">{titulo}</h1>
          {descricao && <p className="text-muted-foreground mt-1 text-sm">{descricao}</p>}
        </div>
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  )
}
