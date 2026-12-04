'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { acompanharRenovacao } from '../acoes'
import { ETAPAS_RENOVACAO, TOM_ETAPA, type EtapaRenovacao } from '../esquemas'

/** Na apólice: mostra a renovação (se houver) ou o botão para começar a acompanhar. */
export function SituacaoRenovacao({
  apoliceId,
  renovacao,
  podeAcompanhar,
}: {
  apoliceId: string
  renovacao: { id: string; etapa: string } | null
  podeAcompanhar: boolean
}) {
  const [ocupado, iniciar] = useTransition()
  if (renovacao)
    return (
      <Link
        href={`/renovacoes/${renovacao.id}`}
        className="inline-flex"
        aria-label="Abrir a renovação"
      >
        <Badge tom={TOM_ETAPA[renovacao.etapa as EtapaRenovacao] ?? 'neutro'}>
          Renovação: {ETAPAS_RENOVACAO[renovacao.etapa as EtapaRenovacao] ?? renovacao.etapa}
        </Badge>
      </Link>
    )
  if (!podeAcompanhar) return null
  return (
    <Button
      size="sm"
      variant="contorno"
      disabled={ocupado}
      onClick={() =>
        iniciar(async () => {
          const r = await acompanharRenovacao(apoliceId)
          if (r?.erro) toast.error(r.erro)
        })
      }
    >
      <RefreshCw aria-hidden /> Acompanhar renovação
    </Button>
  )
}
