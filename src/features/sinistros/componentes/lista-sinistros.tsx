import Link from 'next/link'
import { AlertTriangle, FileWarning } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import {
  ETAPAS_FINAIS_SINISTRO,
  ETAPAS_SINISTRO,
  TOM_ETAPA_SINISTRO,
  type EtapaSinistro,
} from '../esquemas'

export type LinhaSinistro = {
  id: string
  cliente_id: string
  cliente_nome: string
  apolice_id: string
  numero_apolice: string | null
  seguradora: string
  ramo: string
  tipo: string | null
  etapa: string
  numero_sinistro: string | null
  data_ocorrencia: string
  responsavel: string
  docs_pendentes: number
  docs_total: number
  dias_parado: number
  valor_prejuizo: number | null
  valor_indenizado: number | null
  item: string | null
}

export function ListaSinistros({
  linhas,
  mostrarCliente = true,
  vazio,
}: {
  linhas: LinhaSinistro[]
  mostrarCliente?: boolean
  vazio?: React.ReactNode
}) {
  if (linhas.length === 0)
    return (
      vazio ?? (
        <EstadoVazio
          titulo="Nenhum sinistro"
          descricao="Os sinistros abertos e concluídos aparecem aqui."
        />
      )
    )
  return (
    <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
      {linhas.map((s) => {
        const aberto = !ETAPAS_FINAIS_SINISTRO.includes(s.etapa as EtapaSinistro)
        return (
          <li key={s.id}>
            <Link
              href={`/sinistros/${s.id}`}
              className="hover:bg-muted/60 focus-visible:bg-muted flex flex-wrap items-center gap-3 px-4 py-3 focus-visible:outline-none"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {mostrarCliente ? s.cliente_nome : (s.tipo ?? 'Sinistro')}
                  {s.numero_sinistro && (
                    <span className="text-muted-foreground font-normal">
                      {' '}
                      · nº {s.numero_sinistro}
                    </span>
                  )}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {[
                    mostrarCliente ? s.tipo : null,
                    `${s.ramo} · ${s.seguradora}`,
                    s.numero_apolice ? `apólice ${s.numero_apolice}` : null,
                    s.item,
                    `ocorrido em ${formatarData(s.data_ocorrencia)}`,
                    s.responsavel.split(' ')[0],
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {aberto && (s.docs_pendentes > 0 || s.dias_parado >= 7) && (
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
                    {s.docs_pendentes > 0 && (
                      <span className="text-status-atencao inline-flex items-center gap-1">
                        <FileWarning className="size-3.5" aria-hidden /> {s.docs_pendentes}{' '}
                        documento(s) pendente(s)
                      </span>
                    )}
                    {s.dias_parado >= 7 && (
                      <span className="text-status-erro inline-flex items-center gap-1">
                        <AlertTriangle className="size-3.5" aria-hidden /> parado há {s.dias_parado}{' '}
                        dias
                      </span>
                    )}
                  </p>
                )}
              </div>
              <span className="hidden text-right text-sm tabular-nums sm:block">
                {s.valor_indenizado ? (
                  <>
                    {formatarMoeda(s.valor_indenizado)}
                    <span className="text-muted-foreground block text-xs">indenizado</span>
                  </>
                ) : s.valor_prejuizo ? (
                  <>
                    {formatarMoeda(s.valor_prejuizo)}
                    <span className="text-muted-foreground block text-xs">prejuízo estimado</span>
                  </>
                ) : (
                  '—'
                )}
              </span>
              <Badge tom={TOM_ETAPA_SINISTRO[s.etapa as EtapaSinistro] ?? 'neutro'}>
                {ETAPAS_SINISTRO[s.etapa as EtapaSinistro] ?? s.etapa}
              </Badge>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
