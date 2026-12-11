// Faturamento (Módulo 25): mês das faturas, competência e textos. Funções puras, para testar.
//
// O cliente averba as cargas no mês M (competência) e a fatura vence no fim do mês M+1.
// A tela e o Início falam do mês em que a fatura é enviada e vence ("faturas de dezembro"),
// que corresponde à competência do mês anterior ("averbações de novembro").

import { navegarMes, tituloMes } from '@/features/clientes/aniversarios'

export { navegarMes, tituloMes }

export const SITUACOES_FATURA = ['pendente', 'enviada', 'dispensada'] as const
export type SituacaoFatura = (typeof SITUACOES_FATURA)[number]

export const FILTROS_FATURA = ['todas', 'pendente', 'enviada', 'dispensada'] as const
export type FiltroFatura = (typeof FILTROS_FATURA)[number]

/** Primeiro mês com faturas na tela (D157, ajustada em 11/12/2026: a partir de junho/26). */
export const PRIMEIRO_MES_FATURA = '2026-06'

/** "aaaa-mm" válido ou o mês de `hoje` ("aaaa-mm-dd"); nunca antes de PRIMEIRO_MES_FATURA. */
export function lerMesFatura(v: string | undefined, hoje: string): string {
  const mes = v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : hoje.slice(0, 7)
  return mes < PRIMEIRO_MES_FATURA ? PRIMEIRO_MES_FATURA : mes
}

export function lerFiltroFatura(v: string | undefined): FiltroFatura {
  return (FILTROS_FATURA as readonly string[]).includes(v ?? '') ? (v as FiltroFatura) : 'todas'
}

/** Competência (1º dia do mês anterior) das faturas que vencem no mês "aaaa-mm". */
export function competenciaDoMes(mes: string): string {
  return `${navegarMes(mes, -1)}-01`
}

/** Último dia do mês "aaaa-mm" (vencimento padrão das faturas). */
export function vencimentoDoMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10)
}

export type ResumoFaturas = {
  total: number
  enviadas: number
  sem_movimento: number
  faltam: number
}

/** % enviadas entre as que têm fatura (as sem movimento não contam). */
export function percentualEnviadas(r: ResumoFaturas): number {
  const base = r.total - r.sem_movimento
  if (base <= 0) return r.total > 0 ? 100 : 0
  return Math.round((r.enviadas / base) * 100)
}

export function resumir(linhas: { situacao: string }[]): ResumoFaturas {
  const conta = (s: string) => linhas.filter((l) => l.situacao === s).length
  return {
    total: linhas.length,
    enviadas: conta('enviada'),
    sem_movimento: conta('dispensada'),
    faltam: conta('pendente'),
  }
}

/** Agrupa as faturas por cliente, na ordem em que chegam. */
export function agruparPorCliente<T extends { cliente_id: string; cliente_nome: string }>(
  linhas: T[],
) {
  const grupos = new Map<string, { cliente_id: string; cliente_nome: string; itens: T[] }>()
  for (const l of linhas) {
    const g = grupos.get(l.cliente_id) ?? {
      cliente_id: l.cliente_id,
      cliente_nome: l.cliente_nome,
      itens: [],
    }
    g.itens.push(l)
    grupos.set(l.cliente_id, g)
  }
  return [...grupos.values()]
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Filtro da tela: situação e texto (cliente, apólice, seguradora, ramo ou corretor). */
export function filtrarFaturas<
  T extends {
    situacao: string
    cliente_nome: string
    numero_apolice: string | null
    seguradora: string
    ramo: string
    corretores: string | null
  },
>(linhas: T[], filtro: FiltroFatura, busca: string): T[] {
  const termo = semAcento(busca.trim())
  return linhas.filter(
    (l) =>
      (filtro === 'todas' || l.situacao === filtro) &&
      (!termo ||
        semAcento(
          [l.cliente_nome, l.numero_apolice, l.seguradora, l.ramo, l.corretores].join(' '),
        ).includes(termo)),
  )
}
