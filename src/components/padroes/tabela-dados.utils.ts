// Lógica pura da tabela de dados (testada com Vitest).

export type Ordem = { chave: string; direcao: 'asc' | 'desc' } | null

const normalizar = (v: string) =>
  v
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Busca sem acento e sem diferenciar maiúsculas em todos os textos da linha. */
export function filtrarPorBusca<T>(
  linhas: T[],
  termo: string,
  textos: (linha: T) => string[],
): T[] {
  const t = normalizar(termo.trim())
  if (!t) return linhas
  // Também casa números sem pontuação (CPF, placa, telefone digitados "crus").
  const tSemPontuacao = t.replace(/[^0-9a-z]/g, '')
  return linhas.filter((l) =>
    textos(l).some((texto) => {
      const n = normalizar(texto)
      return (
        n.includes(t) ||
        (tSemPontuacao.length > 2 && n.replace(/[^0-9a-z]/g, '').includes(tSemPontuacao))
      )
    }),
  )
}

/** Filtros de seleção: { status: 'ativo', corretor: 'Marco' }. Valor vazio = sem filtro. */
export function aplicarFiltros<T>(
  linhas: T[],
  filtros: Record<string, string>,
  valorDe: (linha: T, chave: string) => string,
): T[] {
  const ativos = Object.entries(filtros).filter(([, v]) => v !== '')
  if (!ativos.length) return linhas
  return linhas.filter((l) => ativos.every(([chave, v]) => valorDe(l, chave) === v))
}

const comparador = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

export function ordenar<T>(
  linhas: T[],
  ordem: Ordem,
  valorDe: (linha: T, chave: string) => unknown,
): T[] {
  if (!ordem) return linhas
  const fator = ordem.direcao === 'asc' ? 1 : -1
  return [...linhas].sort((a, b) => {
    const va = valorDe(a, ordem.chave)
    const vb = valorDe(b, ordem.chave)
    if (va == null && vb == null) return 0
    if (va == null) return 1
    if (vb == null) return -1
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * fator
    if (va instanceof Date && vb instanceof Date) return (va.getTime() - vb.getTime()) * fator
    return comparador.compare(String(va), String(vb)) * fator
  })
}

export function paginar<T>(linhas: T[], pagina: number, porPagina: number) {
  const totalPaginas = Math.max(1, Math.ceil(linhas.length / porPagina))
  const atual = Math.min(Math.max(1, pagina), totalPaginas)
  return {
    itens: linhas.slice((atual - 1) * porPagina, atual * porPagina),
    pagina: atual,
    totalPaginas,
  }
}

function celulaCsv(valor: string) {
  // Evita fórmulas maliciosas ao abrir no Excel (=, +, -, @ no início).
  const seguro = /^[=+\-@]/.test(valor) ? `'${valor}` : valor
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro
}

/** CSV no padrão do Excel brasileiro: separador ";" e BOM para os acentos abrirem certo. */
export function gerarCsv<T>(
  linhas: T[],
  colunas: { titulo: string; valor: (linha: T) => string }[],
) {
  const cabecalho = colunas.map((c) => celulaCsv(c.titulo)).join(';')
  const corpo = linhas.map((l) => colunas.map((c) => celulaCsv(c.valor(l))).join(';'))
  return '﻿' + [cabecalho, ...corpo].join('\r\n')
}
