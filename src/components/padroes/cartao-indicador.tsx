import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Valor em reais com os centavos menores e em cinza (estilo das referências). */
export function ValorReais({ valor, className }: { valor: number; className?: string }) {
  const [inteiro, centavos] = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(valor)
    .split(',')
  return (
    <span className={cn('tabular-nums', className)}>
      <span className="centavos mr-0.5">R$</span>
      {inteiro}
      <span className="centavos">,{centavos}</span>
    </span>
  )
}

/**
 * Cartão de indicador do painel: rótulo, número grande, variação e botão redondo de seta
 * que abre a lista que gerou o número. `destaque` = o único laranja do painel.
 */
export function CartaoIndicador({
  rotulo,
  valor,
  detalhe,
  href,
  destaque = false,
  className,
}: {
  rotulo: string
  valor: React.ReactNode
  detalhe?: React.ReactNode
  href?: string
  destaque?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-cartao relative flex min-h-36 flex-col justify-between gap-4 border p-5',
        destaque
          ? 'from-laranja to-laranja-claro border-transparent bg-linear-to-br text-white'
          : 'border-border bg-card text-card-foreground',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            'text-sm font-medium',
            destaque ? 'text-white/90' : 'text-muted-foreground',
          )}
        >
          {rotulo}
        </p>
        {href && (
          <Link
            href={href}
            aria-label={`Abrir ${rotulo}`}
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-full transition-colors',
              destaque ? 'bg-white/20 hover:bg-white/30' : 'bg-background hover:bg-muted',
            )}
          >
            <ArrowUpRight className="size-4" />
          </Link>
        )}
      </div>
      <div>
        <p className={cn('text-3xl font-semibold', destaque && '[&_.centavos]:text-white/80')}>
          {valor}
        </p>
        {detalhe && (
          <p className={cn('mt-1 text-xs', destaque ? 'text-white/85' : 'text-muted-foreground')}>
            {detalhe}
          </p>
        )}
      </div>
    </div>
  )
}
