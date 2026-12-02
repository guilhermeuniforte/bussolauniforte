'use client'

import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { EstadoVazio } from './estados'
import {
  aplicarFiltros,
  filtrarPorBusca,
  gerarCsv,
  ordenar,
  paginar,
  type Ordem,
} from './tabela-dados.utils'

export type ColunaTabela<T> = {
  chave: string
  titulo: string
  /** Valor usado para ordenar (número, data ou texto). */
  valor: (linha: T) => string | number | Date | null | undefined
  /** Texto usado na busca e no CSV. Padrão: String(valor). */
  texto?: (linha: T) => string
  /** Como desenhar a célula. Padrão: o texto. */
  celula?: (linha: T) => React.ReactNode
  ordenavel?: boolean
  alinhar?: 'esquerda' | 'direita'
  /** Some da lista de cartões no celular (o título do cartão já mostra o principal). */
  ocultarNoCelular?: boolean
}

export type FiltroTabela = {
  chave: string
  titulo: string
  opcoes: { valor: string; rotulo: string }[]
}

/**
 * Tabela de dados padrão: busca, filtros, ordenação, paginação e exportação CSV.
 * No celular vira uma lista de cartões. Os dados chegam prontos (filtrados pelo RLS no servidor).
 */
export function TabelaDados<T>({
  linhas,
  colunas,
  chaveLinha,
  filtros = [],
  porPagina = 10,
  buscaPlaceholder = 'Buscar…',
  nomeArquivo = 'exportacao',
  tituloCartao,
  aoClicarLinha,
  vazio,
}: {
  linhas: T[]
  colunas: ColunaTabela<T>[]
  chaveLinha: (linha: T) => string
  filtros?: FiltroTabela[]
  porPagina?: number
  buscaPlaceholder?: string
  nomeArquivo?: string
  /** Título de cada cartão no celular. Padrão: a primeira coluna. */
  tituloCartao?: (linha: T) => React.ReactNode
  aoClicarLinha?: (linha: T) => void
  vazio?: React.ReactNode
}) {
  const [busca, setBusca] = useState('')
  const [valoresFiltro, setValoresFiltro] = useState<Record<string, string>>({})
  const [ordem, setOrdem] = useState<Ordem>(null)
  const [pagina, setPagina] = useState(1)

  const textoDe = (c: ColunaTabela<T>, l: T) => (c.texto ? c.texto(l) : String(c.valor(l) ?? ''))
  const colunaPorChave = useMemo(() => new Map(colunas.map((c) => [c.chave, c])), [colunas])

  const resultado = useMemo(() => {
    const buscadas = filtrarPorBusca(linhas, busca, (l) => colunas.map((c) => textoDe(c, l)))
    const filtradas = aplicarFiltros(buscadas, valoresFiltro, (l, chave) => {
      const col = colunaPorChave.get(chave)
      return col ? textoDe(col, l) : ''
    })
    return ordenar(filtradas, ordem, (l, chave) => colunaPorChave.get(chave)?.valor(l))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linhas, busca, valoresFiltro, ordem, colunas, colunaPorChave])

  const pag = paginar(resultado, pagina, porPagina)

  function alternarOrdem(chave: string) {
    setOrdem((o) =>
      !o || o.chave !== chave
        ? { chave, direcao: 'asc' }
        : o.direcao === 'asc'
          ? { chave, direcao: 'desc' }
          : null,
    )
  }

  function exportar() {
    const csv = gerarCsv(
      resultado,
      colunas.map((c) => ({ titulo: c.titulo, valor: (l: T) => textoDe(c, l) })),
    )
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${nomeArquivo}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filtrosAtivos = Object.values(valoresFiltro).filter(Boolean).length

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2" />
          <Input
            type="search"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value)
              setPagina(1)
            }}
            placeholder={buscaPlaceholder}
            aria-label="Buscar na lista"
            className="rounded-full pl-11"
          />
        </div>
        {filtros.map((f) => (
          <div key={f.chave} className="lg:w-48">
            <Select
              aria-label={f.titulo}
              value={valoresFiltro[f.chave] ?? ''}
              onChange={(e) => {
                setValoresFiltro((v) => ({ ...v, [f.chave]: e.target.value }))
                setPagina(1)
              }}
              className="rounded-full"
            >
              <option value="">{f.titulo}: todos</option>
              {f.opcoes.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Select>
          </div>
        ))}
        <Button type="button" variant="contorno" onClick={exportar} disabled={!resultado.length}>
          <Download aria-hidden /> Exportar CSV
        </Button>
      </div>

      <p className="text-muted-foreground text-xs" aria-live="polite">
        {resultado.length} {resultado.length === 1 ? 'resultado' : 'resultados'}
        {filtrosAtivos > 0 &&
          ` · ${filtrosAtivos} ${filtrosAtivos === 1 ? 'filtro ativo' : 'filtros ativos'}`}
      </p>

      {resultado.length === 0 ? (
        (vazio ?? (
          <EstadoVazio
            titulo="Nada encontrado"
            descricao="Tente outra busca ou limpe os filtros."
          />
        ))
      ) : (
        <>
          {/* Notebook e tablet: tabela */}
          <div className="rounded-cartao border-border hidden overflow-hidden border md:block">
            <table className="w-full text-sm">
              <thead className="bg-card text-muted-foreground text-left text-xs">
                <tr>
                  {colunas.map((c) => (
                    <th
                      key={c.chave}
                      scope="col"
                      aria-sort={
                        ordem?.chave === c.chave
                          ? ordem.direcao === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                      className={cn(
                        'px-4 py-3 font-medium',
                        c.alinhar === 'direita' && 'text-right',
                      )}
                    >
                      {c.ordenavel ? (
                        <button
                          type="button"
                          onClick={() => alternarOrdem(c.chave)}
                          className="hover:text-foreground focus-visible:ring-azul-violeta inline-flex items-center gap-1 rounded-md focus-visible:ring-2 focus-visible:outline-none"
                        >
                          {c.titulo}
                          {ordem?.chave === c.chave ? (
                            ordem.direcao === 'asc' ? (
                              <ArrowUp className="size-3.5" />
                            ) : (
                              <ArrowDown className="size-3.5" />
                            )
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-50" />
                          )}
                        </button>
                      ) : (
                        c.titulo
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {pag.itens.map((l) => (
                  <tr
                    key={chaveLinha(l)}
                    onClick={aoClicarLinha ? () => aoClicarLinha(l) : undefined}
                    className={cn(
                      'bg-background',
                      aoClicarLinha && 'hover:bg-muted/60 cursor-pointer',
                    )}
                  >
                    {colunas.map((c) => (
                      <td
                        key={c.chave}
                        className={cn(
                          'px-4 py-3',
                          c.alinhar === 'direita' && 'text-right tabular-nums',
                        )}
                      >
                        {c.celula ? c.celula(l) : textoDe(c, l)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: cartões */}
          <ul className="space-y-3 md:hidden">
            {pag.itens.map((l) => (
              <li key={chaveLinha(l)}>
                <div
                  role={aoClicarLinha ? 'button' : undefined}
                  tabIndex={aoClicarLinha ? 0 : undefined}
                  onClick={aoClicarLinha ? () => aoClicarLinha(l) : undefined}
                  className="rounded-cartao border-border bg-card border p-4"
                >
                  <div className="text-foreground font-medium">
                    {tituloCartao
                      ? tituloCartao(l)
                      : colunas[0].celula
                        ? colunas[0].celula(l)
                        : textoDe(colunas[0], l)}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    {colunas
                      .slice(tituloCartao ? 0 : 1)
                      .filter((c) => !c.ocultarNoCelular)
                      .map((c) => (
                        <div key={c.chave} className="min-w-0">
                          <dt className="text-muted-foreground text-xs">{c.titulo}</dt>
                          <dd className="truncate">{c.celula ? c.celula(l) : textoDe(c, l)}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
              </li>
            ))}
          </ul>

          {pag.totalPaginas > 1 && (
            <nav className="flex items-center justify-between gap-2" aria-label="Paginação">
              <Button
                type="button"
                variant="contorno"
                size="sm"
                onClick={() => setPagina(pag.pagina - 1)}
                disabled={pag.pagina <= 1}
              >
                <ChevronLeft aria-hidden /> Anterior
              </Button>
              <span className="text-muted-foreground text-sm">
                Página {pag.pagina} de {pag.totalPaginas}
              </span>
              <Button
                type="button"
                variant="contorno"
                size="sm"
                onClick={() => setPagina(pag.pagina + 1)}
                disabled={pag.pagina >= pag.totalPaginas}
              >
                Próxima <ChevronRight aria-hidden />
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
