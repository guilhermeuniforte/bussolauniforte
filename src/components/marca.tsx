import Image from 'next/image'
import { cn } from '@/lib/utils'

/** Símbolo da Tríade (o mesmo do ícone do app) com o nome ao lado, opcional. */
export function Marca({
  tamanho = 40,
  comNome = true,
  className,
}: {
  tamanho?: number
  comNome?: boolean
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <Image
        src="/marca/triade-icone.png"
        alt={comNome ? '' : 'Tríade'}
        width={tamanho}
        height={tamanho}
        className="shrink-0 rounded-[22%]"
        priority
      />
      {comNome && <span className="text-estrutura text-xl font-semibold">Tríade</span>}
    </span>
  )
}
