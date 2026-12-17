'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, FileText, Loader2, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { SITUACOES_APOLICE, TOM_SITUACAO, type SituacaoApolice } from '../esquemas'

export type LinhaApolice = {
  id: string
  cliente_id: string
  cliente_nome: string
  seguradora: string
  ramo: string
  produto: string | null
  numero_apolice: string | null
  numero_proposta: string | null
  tipo: string
  inicio_vigencia: string
  fim_vigencia: string
  premio_total: number
  comissao_total: number
  situacao: string
  corretores: string | null
}

const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

export function LinhasApolices({
  linhas,
  mostrarCliente = true,
}: {
  linhas: LinhaApolice[]
  mostrarCliente?: boolean
}) {
  return (
    <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
      {linhas.map((a) => (
        <li key={a.id}>
          <Link
            href={`/apolices/${a.id}`}
            className="hover:bg-muted focus-visible:bg-muted flex items-center gap-4 px-4 py-3 transition-colors focus-visible:outline-none"
          >
            <span className="bg-background text-estrutura hidden size-10 shrink-0 items-center justify-center rounded-full sm:flex">
              <FileText className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              {/* Hierarquia: cliente (destaque) → ramo → seguradora (menor). */}
              {mostrarCliente && (
                <p className="text-foreground truncate text-base font-semibold">{a.cliente_nome}</p>
              )}
              <p
                className={
                  mostrarCliente
                    ? 'text-estrutura truncate text-sm font-medium'
                    : 'text-foreground truncate font-semibold'
                }
              >
                {a.ramo}
                {a.produto ? (
                  <span className="text-muted-foreground font-normal"> · {a.produto}</span>
                ) : null}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {[
                  a.seguradora,
                  a.numero_apolice
                    ? `Apólice ${a.numero_apolice}`
                    : a.numero_proposta
                      ? `Proposta ${a.numero_proposta}`
                      : 'Aguardando emissão',
                  `${formatarData(a.inicio_vigencia)} a ${formatarData(a.fim_vigencia)}`,
                  a.corretores,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="hidden text-right text-xs sm:block">
              <p className="tabular-nums">{formatarMoeda(a.premio_total)}</p>
              <p className="text-muted-foreground tabular-nums">
                comissão {formatarMoeda(a.comissao_total)}
              </p>
            </div>
            <Badge tom={TOM_SITUACAO[a.situacao as SituacaoApolice] ?? 'neutro'}>
              {SITUACOES_APOLICE[a.situacao as SituacaoApolice] ?? a.situacao}
            </Badge>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ListaApolices({
  linhas,
  total,
  pagina,
  porPagina,
  seguradoras,
  ramos,
  corretores,
}: {
  linhas: LinhaApolice[]
  total: number
  pagina: number
  porPagina: number
  seguradoras: { id: string; nome: string }[]
  ramos: { id: string; nome: string }[]
  corretores: { id: string; nome: string }[]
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

  const filtro = (chave: string, rotulo: string, opcoes: [string, string][]) => (
    <select
      aria-label={rotulo}
      className={classeSelect}
      value={params.get(chave) ?? ''}
      onChange={(e) => aplicar({ [chave]: e.target.value || null })}
    >
      <option value="">{rotulo}: todos</option>
      {opcoes.map(([v, r]) => (
        <option key={v} value={v}>
          {r}
        </option>
      ))}
    </select>
  )
  const paginas = Math.max(1, Math.ceil(total / porPagina))

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Buscar apólices"
          placeholder="Buscar por nº da apólice, proposta, cliente ou placa…"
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
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {filtro('situacao', 'Situação', Object.entries(SITUACOES_APOLICE))}
        {filtro('vencimento', 'Vencimento', [
          ['proximos30', 'Próximos 30 dias'],
          ['proximos60', 'Próximos 60 dias'],
          ['vencidas', 'Já vencidas'],
        ])}
        {filtro(
          'seguradora',
          'Seguradora',
          seguradoras.map((s) => [s.id, s.nome]),
        )}
        {filtro(
          'ramo',
          'Ramo',
          ramos.map((r) => [r.id, r.nome]),
        )}
        {filtro(
          'corretor',
          'Corretor',
          corretores.map((c) => [c.id, c.nome]),
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        {total === 1 ? '1 apólice' : `${total.toLocaleString('pt-BR')} apólices`}
      </p>
      {linhas.length === 0 ? (
        <EstadoVazio
          icone={FileText}
          titulo="Nenhuma apólice encontrada"
          descricao="Cadastre pela ficha do cliente ou em “Nova apólice”."
        />
      ) : (
        <LinhasApolices linhas={linhas} />
      )}
      {paginas > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-2">
          <Button
            variant="contorno"
            size="sm"
            disabled={pagina <= 1}
            onClick={() => aplicar({ pagina: String(pagina - 1) })}
          >
            <ChevronLeft aria-hidden /> Anterior
          </Button>
          <span className="text-muted-foreground text-sm">
            Página {pagina} de {paginas}
          </span>
          <Button
            variant="contorno"
            size="sm"
            disabled={pagina >= paginas}
            onClick={() => aplicar({ pagina: String(pagina + 1) })}
          >
            Próxima <ChevronRight aria-hidden />
          </Button>
        </nav>
      )}
    </div>
  )
}
