import { AlertTriangle, Inbox } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** Lista ou tela sem nada para mostrar, com uma ação opcional (ex.: "Cadastrar cliente"). */
export function EstadoVazio({
  titulo,
  descricao,
  acao,
  icone: Icone = Inbox,
  className,
}: {
  titulo: string
  descricao?: string
  acao?: React.ReactNode
  icone?: React.ComponentType<{ className?: string }>
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 py-10 text-center', className)}>
      <div className="bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-full">
        <Icone className="size-6" />
      </div>
      <p className="text-foreground font-medium">{titulo}</p>
      {descricao && <p className="text-muted-foreground max-w-sm text-sm">{descricao}</p>}
      {acao}
    </div>
  )
}

/** Falha ao carregar, com botão de tentar de novo (opcional). */
export function EstadoErro({
  titulo = 'Não foi possível carregar',
  descricao = 'Verifique a internet e tente de novo.',
  acao,
  className,
}: {
  titulo?: string
  descricao?: string
  acao?: React.ReactNode
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center gap-3 px-4 py-10 text-center', className)}
    >
      <div className="bg-status-erro/12 text-status-erro flex size-14 items-center justify-center rounded-full">
        <AlertTriangle className="size-6" />
      </div>
      <p className="text-foreground font-medium">{titulo}</p>
      <p className="text-muted-foreground max-w-sm text-sm">{descricao}</p>
      {acao}
    </div>
  )
}

/** Esqueleto de carregamento para listas. */
export function CarregandoLista({ linhas = 5 }: { linhas?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}
