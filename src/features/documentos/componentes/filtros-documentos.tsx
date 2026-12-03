'use client'

import { useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SITUACOES_DOCUMENTO } from '../esquemas'
import type { OpcaoTipo } from './envio-documentos'

const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

export function FiltrosDocumentos({
  tipos,
  ehAdmin,
  total,
  pagina,
  porPagina,
}: {
  tipos: OpcaoTipo[]
  ehAdmin: boolean
  total: number
  pagina: number
  porPagina: number
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [busca, setBusca] = useState(params.get('busca') ?? '')
  const [carregando, iniciar] = useTransition()

  function aplicar(m: Record<string, string | null>) {
    const novo = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(m)) {
      if (v) novo.set(k, v)
      else novo.delete(k)
    }
    if (!('pagina' in m)) novo.delete('pagina')
    iniciar(() => router.replace(`${caminho}?${novo}`, { scroll: false }))
  }

  useEffect(() => {
    if (busca === (params.get('busca') ?? '')) return
    const t = setTimeout(() => aplicar({ busca: busca.trim() || null }), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca])

  const paginas = Math.max(1, Math.ceil(total / porPagina))
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar documentos"
            placeholder="Buscar por nome do documento, do arquivo ou do cliente…"
            className="rounded-full pl-10"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {carregando && (
            <Loader2
              className="text-muted-foreground absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin"
              aria-hidden
            />
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex">
          <select
            aria-label="Tipo"
            className={classeSelect}
            value={params.get('tipo') ?? ''}
            onChange={(e) => aplicar({ tipo: e.target.value || null })}
          >
            <option value="">Tipo: todos</option>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
          <select
            aria-label="Situação"
            className={classeSelect}
            value={params.get('situacao') ?? 'ativos'}
            onChange={(e) =>
              aplicar({ situacao: e.target.value === 'ativos' ? null : e.target.value })
            }
          >
            {Object.entries(SITUACOES_DOCUMENTO)
              .filter(([k]) => k !== 'guarda' || ehAdmin)
              .map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
          </select>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          {total === 1 ? '1 documento' : `${total.toLocaleString('pt-BR')} documentos`}
        </p>
        {paginas > 1 && (
          <div className="flex items-center gap-2">
            <Button
              variant="contorno"
              size="sm"
              disabled={pagina <= 1}
              onClick={() => aplicar({ pagina: String(pagina - 1) })}
              aria-label="Página anterior"
            >
              <ChevronLeft aria-hidden />
            </Button>
            <span className="text-muted-foreground text-xs">
              {pagina}/{paginas}
            </span>
            <Button
              variant="contorno"
              size="sm"
              disabled={pagina >= paginas}
              onClick={() => aplicar({ pagina: String(pagina + 1) })}
              aria-label="Próxima página"
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
