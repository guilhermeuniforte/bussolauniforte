import { cn } from '@/lib/utils'
import { iniciais } from '../recorte'

/** Foto do perfil (ou as iniciais, quando não há foto). */
export function Avatar({
  nome,
  fotoUrl,
  tamanho = 44,
  className,
}: {
  nome: string
  fotoUrl?: string | null
  tamanho?: number
  className?: string
}) {
  return (
    <span
      className={cn(
        'bg-menu-ativo text-menu-ativo-texto flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold',
        className,
      )}
      style={{ width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.34) }}
    >
      {fotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL temporária do Storage
        <img src={fotoUrl} alt="" className="size-full object-cover" />
      ) : (
        iniciais(nome)
      )}
    </span>
  )
}
