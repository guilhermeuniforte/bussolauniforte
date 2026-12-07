import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'
import { chaves, dataObrigatoria, uuidOpcional } from '@/features/apolices/esquemas'
import { moedaParaNumero } from '@/lib/br/validacoes'

export const INDICADORES = {
  comissao_prevista: {
    rotulo: 'Comissão prevista',
    formato: 'moeda',
    ajuda: 'Parte do corretor nas comissões com competência no período (seguros e crédito).',
  },
  comissao_recebida: {
    rotulo: 'Comissão recebida',
    formato: 'moeda',
    ajuda: 'Comissões recebidas no período (seguros e crédito), parte do corretor.',
  },
  premio_novo: {
    rotulo: 'Prêmio de negócios novos',
    formato: 'moeda',
    ajuda: 'Prêmio líquido das apólices novas (não renovações) com início no período.',
  },
  apolices_novas: {
    rotulo: 'Apólices novas',
    formato: 'quantidade',
    ajuda: 'Apólices novas (não renovações) com início de vigência no período.',
  },
  renovacoes: {
    rotulo: 'Renovações feitas',
    formato: 'quantidade',
    ajuda: 'Renovações marcadas como renovadas no período.',
  },
  oportunidades_ganhas: {
    rotulo: 'Oportunidades ganhas',
    formato: 'quantidade',
    ajuda: 'Oportunidades do Comercial ganhas no período.',
  },
  credito_volume: {
    rotulo: 'Volume de crédito e consórcio',
    formato: 'moeda',
    ajuda: 'Valor das cartas e créditos contratados no período.',
  },
  credito_comissao: {
    rotulo: 'Comissão de crédito e consórcio',
    formato: 'moeda',
    ajuda: 'Parte do corretor nas comissões da linha financeira.',
  },
  manual: {
    rotulo: 'Outro (lançado à mão)',
    formato: 'quantidade',
    ajuda: 'Você lança os valores (ex.: visitas, indicações).',
  },
} as const
export type Indicador = keyof typeof INDICADORES

export const PERIODOS_META = {
  mes: 'Este mês',
  proximo_mes: 'Próximo mês',
  trimestre: 'Este trimestre',
  semestre: 'Este semestre',
  ano: 'Este ano',
  personalizado: 'Escolher as datas',
} as const
export type PeriodoMeta = keyof typeof PERIODOS_META

const iso = (a: number, m: number, d: number) =>
  `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const ultimoDia = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate()

/** Início e fim (aaaa-mm-dd) de um período padrão, a partir de hoje (aaaa-mm-dd, fuso SP). */
export function intervaloMeta(periodo: Exclude<PeriodoMeta, 'personalizado'>, hoje: string) {
  const [a, m] = hoje.split('-').map(Number) as [number, number]
  switch (periodo) {
    case 'proximo_mes': {
      const pa = m === 12 ? a + 1 : a
      const pm = m === 12 ? 1 : m + 1
      return { inicio: iso(pa, pm, 1), fim: iso(pa, pm, ultimoDia(pa, pm)) }
    }
    case 'trimestre': {
      const q = Math.floor((m - 1) / 3) * 3 + 1
      return { inicio: iso(a, q, 1), fim: iso(a, q + 2, ultimoDia(a, q + 2)) }
    }
    case 'semestre': {
      const s = m <= 6 ? 1 : 7
      return { inicio: iso(a, s, 1), fim: iso(a, s + 5, ultimoDia(a, s + 5)) }
    }
    case 'ano':
      return { inicio: iso(a, 1, 1), fim: iso(a, 12, 31) }
    default:
      return { inicio: iso(a, m, 1), fim: iso(a, m, ultimoDia(a, m)) }
  }
}

const dias = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000)

/** Situação da meta: no ritmo, atrás, atingida ou encerrada sem bater. */
export function situacaoMeta(m: {
  realizado: number
  valor_alvo: number
  esperado_hoje: number
  fim: string
  inicio: string
  hoje: string
}): { rotulo: string; tom: TomStatus; projecao: number | null } {
  const total = dias(m.inicio, m.fim) + 1
  const corridos = Math.min(total, Math.max(0, dias(m.inicio, m.hoje) + 1))
  const projecao = corridos > 0 && m.hoje <= m.fim ? (m.realizado / corridos) * total : null
  if (m.realizado >= m.valor_alvo) return { rotulo: 'Atingida', tom: 'ok', projecao }
  if (m.hoje > m.fim) return { rotulo: 'Não atingida', tom: 'erro', projecao: null }
  if (m.hoje < m.inicio) return { rotulo: 'Ainda não começou', tom: 'neutro', projecao: null }
  if (m.realizado >= m.esperado_hoje) return { rotulo: 'No ritmo', tom: 'ok', projecao }
  if (m.realizado >= m.esperado_hoje * 0.8)
    return { rotulo: 'Um pouco atrás', tom: 'atencao', projecao }
  return { rotulo: 'Atrás do ritmo', tom: 'erro', projecao }
}

/** Agrupa as metas por pessoa (equipe primeiro, depois quem está logado, depois os demais). */
export function agruparMetas<T extends { usuario_id: string | null; usuario: string }>(
  metas: T[],
  usuarioId: string,
) {
  const grupos = new Map<string, { titulo: string; metas: T[] }>()
  for (const m of metas) {
    const chave = m.usuario_id ?? 'equipe'
    const g = grupos.get(chave) ?? { titulo: m.usuario_id ? m.usuario : 'Equipe', metas: [] }
    g.metas.push(m)
    grupos.set(chave, g)
  }
  const peso = (k: string) => (k === 'equipe' ? 0 : k === usuarioId ? 1 : 2)
  return [...grupos.entries()]
    .sort(([a, ga], [b, gb]) => peso(a) - peso(b) || ga.titulo.localeCompare(gb.titulo, 'pt-BR'))
    .map(([chave, g]) => ({ chave, ...g }))
}

const vazio = (v: unknown) =>
  v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v

const numeroPositivo = (msg: string) =>
  z.preprocess(
    (v) => {
      const t = vazio(v)
      if (t === null) return Number.NaN
      return typeof t === 'string' ? (moedaParaNumero(t) ?? Number(t.replace(',', '.'))) : t
    },
    z.number({ error: msg }).gt(0, msg).max(999_999_999_999, msg),
  )

export const metaSchema = z
  .object({
    usuario_id: uuidOpcional,
    titulo: z.preprocess(vazio, z.string().trim().max(120, 'Máximo de 120 caracteres.').nullable()),
    indicador: z.enum(chaves(INDICADORES), { error: 'Escolha o que vai ser medido.' }),
    inicio: dataObrigatoria,
    fim: dataObrigatoria,
    valor_alvo: numeroPositivo('Informe um alvo maior que zero.'),
    observacoes: z.preprocess(
      vazio,
      z.string().trim().max(1000, 'Máximo de 1000 caracteres.').nullable(),
    ),
  })
  .refine((m) => m.fim >= m.inicio, {
    path: ['fim'],
    message: 'O fim precisa ser depois do início.',
  })
  .refine((m) => dias(m.inicio, m.fim) <= 366, {
    path: ['fim'],
    message: 'Período de no máximo um ano.',
  })
export type MetaEntrada = z.infer<typeof metaSchema>

export const lancamentoSchema = z.object({
  meta_id: z.uuid(),
  data: dataObrigatoria,
  valor: z.preprocess(
    (v) => (typeof v === 'string' ? Number(v.replace(/\./g, '').replace(',', '.')) : v),
    z
      .number({ error: 'Informe o valor.' })
      .refine((n) => n !== 0 && Number.isFinite(n), 'Informe o valor.'),
  ),
  descricao: z.preprocess(
    vazio,
    z.string().trim().max(300, 'Máximo de 300 caracteres.').nullable(),
  ),
})
