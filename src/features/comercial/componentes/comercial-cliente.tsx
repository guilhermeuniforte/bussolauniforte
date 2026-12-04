import Link from 'next/link'
import { Plus, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { ETAPAS_FUNIL, TIPOS_FUNIL, TOM_FUNIL, type EtapaFunil } from '../esquemas'
import type { LinhaFunil } from './painel-funil'

/** Aba "Comercial" da ficha do cliente: oportunidades e renovações, abertas e concluídas. */
export function ComercialCliente({
  clienteId,
  linhas,
}: {
  clienteId: string
  linhas: LinhaFunil[]
}) {
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button asChild size="sm">
          <Link href={`/comercial/nova?cliente=${clienteId}`}>
            <Plus aria-hidden /> Nova oportunidade
          </Link>
        </Button>
      </div>
      {linhas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma oportunidade"
          descricao="Crie uma oportunidade para um seguro novo, venda cruzada ou endosso."
        />
      ) : (
        <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
          {linhas.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-4 py-3">
              <Link
                href={l.origem === 'renovacao' ? `/renovacoes/${l.id}` : `/comercial/${l.id}`}
                className="min-w-0 flex-1 focus-visible:underline focus-visible:outline-none"
              >
                <p className="flex items-center gap-1.5 truncate font-medium">
                  {l.origem === 'renovacao' && (
                    <RefreshCw className="text-muted-foreground size-3.5" aria-hidden />
                  )}
                  {[l.ramo, l.titulo && l.origem !== 'renovacao' ? l.titulo : null]
                    .filter(Boolean)
                    .join(' · ') || 'Sem ramo'}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {[
                    TIPOS_FUNIL[l.tipo as keyof typeof TIPOS_FUNIL],
                    l.corretores.map((c) => c.nome.split(' ')[0]).join(', '),
                    `criada em ${formatarData(l.criado_em)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </Link>
              <span className="hidden text-sm tabular-nums sm:block">
                {l.valor ? formatarMoeda(l.valor) : '—'}
              </span>
              <Badge tom={TOM_FUNIL[l.etapa as EtapaFunil] ?? 'neutro'}>
                {ETAPAS_FUNIL[l.etapa as EtapaFunil] ?? l.etapa}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
