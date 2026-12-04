'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Smartphone, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { formatarDataHora } from '@/lib/formatadores'
import { removerAparelho } from '../acoes'

export function ListaAparelhos({
  aparelhos,
}: {
  aparelhos: {
    id: string
    aparelho: string | null
    criado_em: string
    ultimo_envio_em: string | null
  }[]
}) {
  const router = useRouter()
  const [ocupado, iniciar] = useTransition()
  if (!aparelhos.length)
    return <p className="text-muted-foreground text-sm">Nenhum aparelho ativado ainda.</p>
  return (
    <ul className="divide-border divide-y">
      {aparelhos.map((a) => (
        <li key={a.id} className="flex items-center gap-3 py-3">
          <Smartphone className="text-muted-foreground size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{a.aparelho || 'Aparelho'}</p>
            <p className="text-muted-foreground text-xs">
              Ativado em {formatarDataHora(a.criado_em)}
              {a.ultimo_envio_em ? ` · último envio ${formatarDataHora(a.ultimo_envio_em)}` : ''}
            </p>
          </div>
          <Button
            size="sm"
            variant="fantasma"
            aria-label={`Remover ${a.aparelho || 'aparelho'}`}
            disabled={ocupado}
            onClick={() =>
              iniciar(async () => {
                const r = await removerAparelho({ id: a.id })
                if (r.erro) toast.error(r.erro)
                else router.refresh()
              })
            }
          >
            <Trash2 aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  )
}
