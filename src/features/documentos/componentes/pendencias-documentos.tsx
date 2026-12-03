import Link from 'next/link'
import { AlertTriangle, ArrowUpRight, CalendarClock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatarData } from '@/lib/formatadores'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { buscarDocumentos } from '../dados'

/** Pendências da tela inicial: documentos vencidos e vencendo nos próximos 30 dias (ex.: CNH, CRLV). */
export async function PendenciasDocumentos() {
  const supabase = await criarClienteServidor()
  const [vencendo, vencidos] = await Promise.all([
    buscarDocumentos(supabase, { situacao: 'vencendo', limite: 5 }),
    buscarDocumentos(supabase, { situacao: 'vencidos', limite: 5 }),
  ])
  if (!vencendo.total && !vencidos.total) return null
  const linhas = [
    ...vencidos.linhas.map((l) => ({ ...l, vencido: true })),
    ...vencendo.linhas.map((l) => ({ ...l, vencido: false })),
  ].slice(0, 6)
  return (
    <section className="rounded-cartao border-border bg-card border p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-estrutura flex items-center gap-2 text-lg font-semibold">
          <CalendarClock className="size-5" aria-hidden /> Documentos com validade
        </h2>
        <div className="flex gap-2 text-xs">
          {vencidos.total > 0 && (
            <Link href="/documentos?situacao=vencidos" className="hover:underline">
              <Badge tom="erro">{vencidos.total} vencido(s)</Badge>
            </Link>
          )}
          {vencendo.total > 0 && (
            <Link href="/documentos?situacao=vencendo" className="hover:underline">
              <Badge tom="atencao">{vencendo.total} vencendo</Badge>
            </Link>
          )}
        </div>
      </div>
      <ul className="divide-border divide-y">
        {linhas.map((l) => (
          <li key={l.id}>
            <Link
              href={`/clientes/${l.cliente_id}?aba=documentos`}
              className="hover:bg-muted -mx-2 flex items-center gap-3 rounded-lg px-2 py-2 text-sm"
            >
              {l.vencido && (
                <AlertTriangle className="text-status-erro size-4 shrink-0" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{l.tipo_nome}</span> · {l.cliente_nome}
              </span>
              <span
                className={l.vencido ? 'text-status-erro text-xs' : 'text-muted-foreground text-xs'}
              >
                {l.vencido ? 'venceu' : 'vence'} {l.validade ? formatarData(l.validade) : ''}
              </span>
              <ArrowUpRight className="text-muted-foreground size-4" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
