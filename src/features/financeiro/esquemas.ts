import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'
import { dataBrParaIso, moedaParaNumero } from '@/lib/br/validacoes'

export const STATUS_PARCELA = {
  a_vencer: 'A vencer',
  atrasada: 'Atrasada',
  paga: 'Paga',
  cancelada: 'Cancelada',
  sem_informacao: 'Sem informação',
} as const
export type StatusParcela = keyof typeof STATUS_PARCELA
export const TOM_PARCELA: Record<StatusParcela, TomStatus> = {
  a_vencer: 'neutro',
  atrasada: 'erro',
  paga: 'ok',
  cancelada: 'neutro',
  sem_informacao: 'neutro',
}

/**
 * Parcela em aberto (ainda não paga nem cancelada). "Sem informação" (Módulo 33) é parcela de
 * apólice importada sem dado de pagamento: fica em aberto, mas nunca vira atrasada sozinha.
 */
export function parcelaAberta(status: string): boolean {
  return status === 'a_vencer' || status === 'atrasada' || status === 'sem_informacao'
}

export const STATUS_COMISSAO = {
  prevista: 'Prevista',
  recebida: 'Recebida',
  divergente: 'Com diferença',
  cancelada: 'Cancelada',
} as const
export type StatusComissao = keyof typeof STATUS_COMISSAO
export const TOM_COMISSAO: Record<StatusComissao, TomStatus> = {
  prevista: 'neutro',
  recebida: 'ok',
  divergente: 'atencao',
  cancelada: 'neutro',
}

export const METODOS_ESTORNO = {
  pro_rata: {
    rotulo: 'Pelos dias que faltavam',
    ajuda: 'Comissão × dias restantes da vigência ÷ dias da vigência.',
  },
  parcelas_nao_pagas: {
    rotulo: 'Só sobre as parcelas não pagas',
    ajuda: 'À vista: proporcional às parcelas em aberto. Parcelada: cancela as que não vieram.',
  },
  valor: {
    rotulo: 'Valor informado',
    ajuda: 'O valor que veio no extrato da seguradora ou no Mapa da Uniforte.',
  },
} as const
export type MetodoEstorno = keyof typeof METODOS_ESTORNO

export const ORIGENS_MODELO = {
  uniforte: 'Mapa de Comissão da Uniforte',
  seguradora: 'Extrato de seguradora',
} as const

/** Campos que a conferência entende; os dois primeiros são obrigatórios. */
export const CAMPOS_MAPEAMENTO = {
  apolice: { rotulo: 'Nº da apólice', obrigatorio: true },
  valor: { rotulo: 'Valor da comissão', obrigatorio: true },
  endosso: { rotulo: 'Nº do endosso', obrigatorio: false },
  parcela: { rotulo: 'Nº da parcela', obrigatorio: false },
  data: { rotulo: 'Data do pagamento', obrigatorio: false },
  cliente: { rotulo: 'Cliente (só para conferir)', obrigatorio: false },
} as const
export type CampoMapeamento = keyof typeof CAMPOS_MAPEAMENTO

const uuid = z.uuid()
const dataBr = (msg: string) =>
  z.string().transform((v, ctx) => {
    const iso = dataBrParaIso(v)
    if (!iso) {
      ctx.addIssue({ code: 'custom', message: msg })
      return z.NEVER
    }
    return iso
  })
const valorMoeda = (permitirNegativo = false) =>
  z.string().transform((v, ctx) => {
    const negativo = permitirNegativo && v.trim().startsWith('-')
    const n = moedaParaNumero(v.replace('-', ''))
    if (n === null || Number.isNaN(n)) {
      ctx.addIssue({ code: 'custom', message: 'Valor inválido.' })
      return z.NEVER
    }
    return negativo ? -n : n
  })

export const parcelaSchema = z.object({
  id: uuid,
  vencimento: dataBr('Informe o vencimento (dd/mm/aaaa).'),
  valor: valorMoeda(),
  observacoes: z
    .string()
    .trim()
    .max(1000)
    .transform((v) => v || null),
})

export const baixaSchema = z.object({
  ids: z.array(uuid).min(1, 'Escolha ao menos uma parcela.').max(200),
  data_pagamento: dataBr('Informe a data do pagamento (dd/mm/aaaa).'),
})

export const recebimentoSchema = z.object({
  id: uuid,
  valor_recebido: valorMoeda(true),
  data_recebimento: dataBr('Informe a data (dd/mm/aaaa).'),
})

export const ajusteComissaoSchema = z.object({
  id: uuid,
  valor_bruto: valorMoeda(true),
  percentual_parceiro: z
    .string()
    .transform((v) => Number(v.replace('%', '').replace(',', '.').trim()))
    .pipe(z.number({ error: 'Informe um número.' }).min(0, 'Mínimo 0%.').max(100, 'Máximo 100%.')),
  observacoes: z
    .string()
    .trim()
    .max(1000)
    .transform((v) => v || null),
})

export const estornoSchema = z
  .object({
    apolice_id: uuid,
    metodo: z.enum(Object.keys(METODOS_ESTORNO) as [MetodoEstorno, ...MetodoEstorno[]]),
    data: dataBr('Informe a data do cancelamento (dd/mm/aaaa).'),
    valor: z.string().optional(),
    cancelar_parcelas: z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean()),
    observacoes: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .transform((v) => v || null),
  })
  .transform((d, ctx) => {
    let valor: number | null = null
    if (d.metodo === 'valor') {
      const n = moedaParaNumero((d.valor ?? '').replace('-', ''))
      if (n === null || Number.isNaN(n) || n <= 0) {
        ctx.addIssue({ code: 'custom', path: ['valor'], message: 'Informe o valor do estorno.' })
        return z.NEVER
      }
      valor = n
    }
    return { ...d, valor }
  })

export const modeloSchema = z.object({
  id: uuid.optional(),
  nome: z.string().trim().min(2, 'Dê um nome ao modelo.').max(80),
  origem: z.enum(['uniforte', 'seguradora']),
  seguradora_id: z.preprocess((v) => (v === '' ? null : v), uuid.nullable()),
  linha_cabecalho: z.coerce.number().int().min(1).max(50),
  mapeamento: z
    .record(z.string(), z.string())
    .refine((m) => !!m.apolice && !!m.valor, 'Indique as colunas do nº da apólice e do valor.'),
})

// ------------------------------------------------------------------------------------
// Conversão das células da planilha (o que vem do arquivo é texto ou número)
// ------------------------------------------------------------------------------------

/** "1.234,56", "1234.56", "-R$ 10,00", "(10,00)", 1234.56 → número. */
export function lerValor(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : null
  if (typeof v !== 'string') return null
  let t = v.trim()
  if (!t) return null
  let negativo = false
  if (/^\(.*\)$/.test(t)) {
    negativo = true
    t = t.slice(1, -1)
  }
  if (t.includes('-')) negativo = true
  t = t.replace(/[^\d.,]/g, '')
  if (!t) return null
  const ultimaVirgula = t.lastIndexOf(',')
  const ultimoPonto = t.lastIndexOf('.')
  if (ultimaVirgula > ultimoPonto) t = t.replace(/\./g, '').replace(',', '.')
  else if (ultimoPonto > ultimaVirgula && ultimaVirgula >= 0) t = t.replace(/,/g, '')
  else if (ultimaVirgula === -1 && (t.match(/\./g) ?? []).length > 1) t = t.replace(/\./g, '')
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return Math.round((negativo ? -n : n) * 100) / 100
}

/** "05/12/2026", "2026-12-05", "05/12/26" ou número de série do Excel → aaaa-mm-dd. */
export function lerData(v: unknown): string | null {
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000)
    return d.toISOString().slice(0, 10)
  }
  if (typeof v !== 'string') return null
  const t = v.trim()
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (m) {
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3]
    const iso = `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    const d = new Date(`${iso}T00:00:00Z`)
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso
  }
  return null
}

export function lerInteiro(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) ? v : null
  if (typeof v !== 'string') return null
  const m = v.match(/\d+/)
  return m ? Number(m[0]) : null
}

const texto = (v: unknown) => (v === null || v === undefined ? null : String(v).trim() || null)

export type LinhaImportacao = {
  linha: number
  apolice: string | null
  endosso: string | null
  parcela: number | null
  valor: number
  data: string | null
  cliente: string | null
}

/**
 * Aplica o mapeamento às linhas da planilha. `linhas` inclui o cabeçalho na posição
 * `linhaCabecalho - 1`. Linhas sem nº de apólice ou sem valor são puladas (totais, rodapés).
 */
export function mapearLinhas(
  linhas: unknown[][],
  linhaCabecalho: number,
  mapeamento: Partial<Record<CampoMapeamento, string>>,
): { linhas: LinhaImportacao[]; puladas: number } {
  const cabecalho = (linhas[linhaCabecalho - 1] ?? []).map((c) => String(c ?? '').trim())
  const indice = (campo: CampoMapeamento) => {
    const nome = mapeamento[campo]
    return nome ? cabecalho.indexOf(nome) : -1
  }
  const i = {
    apolice: indice('apolice'),
    valor: indice('valor'),
    endosso: indice('endosso'),
    parcela: indice('parcela'),
    data: indice('data'),
    cliente: indice('cliente'),
  }
  const saida: LinhaImportacao[] = []
  let puladas = 0
  for (let n = linhaCabecalho; n < linhas.length; n++) {
    const l = linhas[n] ?? []
    if (l.every((c) => c === null || c === undefined || String(c).trim() === '')) continue
    const apolice = i.apolice >= 0 ? texto(l[i.apolice]) : null
    const valor = i.valor >= 0 ? lerValor(l[i.valor]) : null
    if (!apolice || /^(sub)?total/i.test(apolice) || valor === null || valor === 0) {
      puladas++
      continue
    }
    saida.push({
      linha: n + 1,
      apolice,
      valor,
      endosso: i.endosso >= 0 ? texto(l[i.endosso]) : null,
      parcela: i.parcela >= 0 ? lerInteiro(l[i.parcela]) : null,
      data: i.data >= 0 ? lerData(l[i.data]) : null,
      cliente: i.cliente >= 0 ? texto(l[i.cliente]) : null,
    })
  }
  return { linhas: saida, puladas }
}

/** Mês atual em Brasília (aaaa-mm). */
export function mesAtual() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())
}
