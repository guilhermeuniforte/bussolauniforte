import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarMoeda } from '@/lib/formatadores'
import { ETAPAS_OPERACAO, MODALIDADES, TOM_ETAPA_OPERACAO, type EtapaOperacao } from '../esquemas'
import type { LinhaOperacao } from './lista-operacoes'

/** Aba "Crédito e consórcio" da ficha do cliente. */
export function CreditoCliente({
  clienteId,
  linhas,
}: {
  clienteId: string
  linhas: LinhaOperacao[]
}) {
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button asChild size="sm">
          <Link href={`/credito/nova?cliente=${clienteId}`}>
            <Plus aria-hidden /> Nova operação
          </Link>
        </Button>
      </div>
      {linhas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum consórcio ou crédito"
          descricao="Consórcios, créditos com garantia e financiamentos deste cliente aparecem aqui."
        />
      ) : (
        <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
          {linhas.map((o) => {
            const valor =
              o.modalidade === 'consorcio'
                ? o.valor_carta
                : (o.valor_liberado ?? o.valor_solicitado)
            return (
              <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                <Link
                  href={`/credito/${o.id}`}
                  className="min-w-0 flex-1 focus-visible:underline focus-visible:outline-none"
                >
                  <p className="truncate font-medium">
                    {o.produto}{' '}
                    <span className="text-muted-foreground font-normal">· {o.instituicao}</span>
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {[
                      MODALIDADES[o.modalidade as keyof typeof MODALIDADES],
                      o.grupo || o.cota ? `grupo ${o.grupo ?? '—'} / cota ${o.cota ?? '—'}` : null,
                      o.numero_contrato ? `contrato ${o.numero_contrato}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </Link>
                <span className="hidden text-sm tabular-nums sm:block">
                  {valor ? formatarMoeda(valor) : '—'}
                </span>
                <Badge tom={TOM_ETAPA_OPERACAO[o.etapa as EtapaOperacao] ?? 'neutro'}>
                  {ETAPAS_OPERACAO[o.etapa as EtapaOperacao] ?? o.etapa}
                </Badge>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
