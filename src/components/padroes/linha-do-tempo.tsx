import { formatarDataHora } from '@/lib/formatadores'
import { cn } from '@/lib/utils'

export type EventoLinhaDoTempo = {
  id: string | number
  quando: string | Date
  titulo: string
  descricao?: string
  autor?: string
  tom?: 'padrao' | 'destaque' | 'erro'
  /** Botão opcional no canto do item (ex.: remover). */
  acao?: React.ReactNode
}

/** Histórico em ordem cronológica (mais recente primeiro), usado nas fichas e na auditoria. */
export function LinhaDoTempo({ eventos }: { eventos: EventoLinhaDoTempo[] }) {
  return (
    <ol className="border-border relative space-y-5 border-l-2 pl-6">
      {eventos.map((e) => (
        <li key={e.id} className="relative">
          <span
            className={cn(
              'border-background absolute top-1.5 -left-[31px] size-3 rounded-full border-2',
              e.tom === 'destaque'
                ? 'bg-laranja'
                : e.tom === 'erro'
                  ? 'bg-status-erro'
                  : 'bg-azul-violeta',
            )}
            aria-hidden
          />
          <div className="flex items-start justify-between gap-2">
            <p className="text-foreground text-sm font-medium">{e.titulo}</p>
            {e.acao && <div className="-mt-1 shrink-0">{e.acao}</div>}
          </div>
          {e.descricao && <p className="text-muted-foreground mt-0.5 text-sm">{e.descricao}</p>}
          <p className="text-muted-foreground mt-1 text-xs">
            <time dateTime={new Date(e.quando).toISOString()}>{formatarDataHora(e.quando)}</time>
            {e.autor && ` · ${e.autor}`}
          </p>
        </li>
      ))}
    </ol>
  )
}
