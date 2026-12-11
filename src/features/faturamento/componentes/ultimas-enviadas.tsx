import { ExternalLink, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatarDataHora, formatarMoeda } from '@/lib/formatadores'

export type FaturaEnviada = {
  id: string
  cliente: string
  apolice: string
  valor: number | null
  enviadaEm: string
  por: string | null
  link: string | null
}

/** Faturamento → "Últimas enviadas": as 5 faturas enviadas mais recentes (Módulo 29C). */
export function UltimasEnviadas({ itens }: { itens: FaturaEnviada[] }) {
  if (!itens.length) return null
  return (
    <section
      aria-labelledby="titulo-ultimas-enviadas"
      className="rounded-cartao border-border bg-card space-y-3 border p-4"
    >
      <h2 id="titulo-ultimas-enviadas" className="flex items-center gap-2 font-semibold">
        <Send className="text-muted-foreground size-4" aria-hidden /> Últimas enviadas
      </h2>
      <ul className="divide-border divide-y">
        {itens.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{f.cliente}</p>
              <p className="text-muted-foreground truncate text-xs">
                {f.apolice}
                {f.por ? ` · por ${f.por}` : ''}
              </p>
            </div>
            <div className="text-right text-sm">
              <p className="tabular-nums">{f.valor != null ? formatarMoeda(f.valor) : '—'}</p>
              <p className="text-muted-foreground text-xs">{formatarDataHora(f.enviadaEm)}</p>
            </div>
            {f.link && (
              <Button asChild size="sm" variant="fantasma" aria-label="Abrir e-mail">
                <a href={f.link} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                </a>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
