'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Building2, ChevronLeft, ChevronRight, Loader2, Search, UserRound } from 'lucide-react'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EstadoVazio } from '@/components/padroes/estados'
import { mascaraCpfCnpj } from '@/lib/br/mascaras'
import { ORIGENS_CLIENTE, STATUS_CLIENTE, type StatusCliente } from '../esquemas'

export type LinhaCliente = {
  id: string
  tipo: string
  nome: string
  nome_fantasia: string | null
  documento: string | null
  telefone: string | null
  whatsapp: string | null
  email: string | null
  cidade: string | null
  uf: string | null
  status: string
  responsavel: string | null
  corretores?: string | null
}

export const TOM_STATUS: Record<StatusCliente, TomStatus> = {
  ativo: 'ok',
  prospect: 'destaque',
  inativo: 'neutro',
}

const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

export function ListaClientes({
  linhas,
  total,
  pagina,
  porPagina,
  corretores,
  equipe = [],
}: {
  linhas: LinhaCliente[]
  total: number
  pagina: number
  porPagina: number
  corretores: { id: string; nome: string }[]
  /** Cadastro de corretores (com e sem usuário), para filtrar por qualquer um dos ligados. */
  equipe?: { id: string; nome: string }[]
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [busca, setBusca] = useState(params.get('busca') ?? '')
  const [carregando, iniciar] = useTransition()

  function aplicar(mudancas: Record<string, string | null>) {
    const novo = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(mudancas)) {
      if (v) novo.set(k, v)
      else novo.delete(k)
    }
    if (!('pagina' in mudancas)) novo.delete('pagina')
    iniciar(() => router.replace(`${caminho}?${novo.toString()}`, { scroll: false }))
  }

  // Busca enquanto digita, com uma pequena pausa.
  useEffect(() => {
    const atual = params.get('busca') ?? ''
    if (busca === atual) return
    const t = setTimeout(() => aplicar({ busca: busca.trim() || null }), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca])

  const paginas = Math.max(1, Math.ceil(total / porPagina))
  const filtrando = !!(
    params.get('busca') ||
    params.get('status') ||
    params.get('responsavel') ||
    params.get('corretor') ||
    params.get('origem')
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar clientes"
            placeholder="Buscar por nome, CPF/CNPJ, telefone, e-mail ou placa…"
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
            aria-label="Situação"
            className={classeSelect}
            value={params.get('status') ?? ''}
            onChange={(e) => aplicar({ status: e.target.value || null })}
          >
            <option value="">Situação: todas</option>
            {Object.entries(STATUS_CLIENTE).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </select>
          <select
            aria-label="Responsável"
            className={classeSelect}
            value={params.get('responsavel') ?? ''}
            onChange={(e) => aplicar({ responsavel: e.target.value || null })}
          >
            <option value="">Responsável: todos</option>
            {corretores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          {equipe.length > 0 && (
            <select
              aria-label="Corretor"
              className={classeSelect}
              value={params.get('corretor') ?? ''}
              onChange={(e) => aplicar({ corretor: e.target.value || null })}
            >
              <option value="">Corretor: todos</option>
              {equipe.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Origem"
            className={classeSelect}
            value={params.get('origem') ?? ''}
            onChange={(e) => aplicar({ origem: e.target.value || null })}
          >
            <option value="">Origem: todas</option>
            {Object.entries(ORIGENS_CLIENTE).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-muted-foreground text-xs" aria-live="polite">
        {total === 1 ? '1 cliente' : `${total.toLocaleString('pt-BR')} clientes`}
      </p>

      {linhas.length === 0 ? (
        <EstadoVazio
          titulo={filtrando ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'}
          descricao={
            filtrando
              ? 'Tente outro termo ou limpe os filtros.'
              : 'Cadastre o primeiro cliente para começar.'
          }
          acao={
            filtrando ? (
              <Button
                variant="contorno"
                onClick={() => {
                  setBusca('')
                  aplicar({
                    busca: null,
                    status: null,
                    responsavel: null,
                    corretor: null,
                    origem: null,
                  })
                }}
              >
                Limpar filtros
              </Button>
            ) : (
              <Button asChild>
                <Link href="/clientes/novo">Cadastrar cliente</Link>
              </Button>
            )
          }
        />
      ) : (
        <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
          {linhas.map((c) => {
            const Icone = c.tipo === 'pj' ? Building2 : UserRound
            return (
              <li key={c.id}>
                <Link
                  href={`/clientes/${c.id}`}
                  className="hover:bg-muted focus-visible:bg-muted flex items-center gap-4 px-4 py-3 transition-colors focus-visible:outline-none"
                >
                  <span className="bg-background text-estrutura flex size-10 shrink-0 items-center justify-center rounded-full">
                    <Icone className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.nome}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[
                        c.nome_fantasia,
                        c.documento ? mascaraCpfCnpj(c.documento) : null,
                        c.cidade && c.uf ? `${c.cidade}/${c.uf}` : c.cidade,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Sem documento'}
                    </p>
                  </div>
                  <div className="hidden text-right text-xs sm:block">
                    <p>{c.whatsapp ?? c.telefone ?? ''}</p>
                    <p className="text-muted-foreground max-w-56 truncate">
                      {c.corretores || c.responsavel || 'Sem responsável'}
                    </p>
                  </div>
                  <Badge tom={TOM_STATUS[c.status as StatusCliente] ?? 'neutro'}>
                    {STATUS_CLIENTE[c.status as StatusCliente] ?? c.status}
                  </Badge>
                </Link>
              </li>
            )
          })}
        </ul>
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
