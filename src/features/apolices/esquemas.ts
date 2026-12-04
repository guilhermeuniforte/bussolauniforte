import { z } from 'zod'
import { dataBrParaIso, moedaParaNumero } from '@/lib/br/validacoes'
import { textoOpcional, vazioParaNull } from '@/features/cadastros/esquemas'
import type { TomStatus } from '@/components/ui/badge'

// ------------------------------------------------------------------------------------
// Rótulos
// ------------------------------------------------------------------------------------
export const TIPOS_APOLICE = {
  individual: 'Individual',
  frota: 'Frota',
  aberta_averbavel: 'Aberta (averbável)',
  coletiva: 'Coletiva',
} as const
export const FORMAS_PAGAMENTO = {
  boleto: 'Boleto',
  debito: 'Débito em conta',
  cartao: 'Cartão de crédito',
  carne: 'Carnê',
  pix: 'Pix',
  outro: 'Outro',
} as const
export const RECEBIMENTO_COMISSAO = {
  via_uniforte: 'Via Uniforte (Mapa de Comissão)',
  direto_seguradora: 'Direto da seguradora',
} as const
export const PAGAMENTO_COMISSAO = {
  a_vista: 'À vista (de uma vez)',
  parcelada: 'Acompanhando as parcelas',
} as const
export const SITUACOES_APOLICE = {
  proposta: 'Proposta',
  emitida: 'Emitida',
  vigente: 'Vigente',
  vencida: 'Vencida',
  renovada: 'Renovada',
  cancelada: 'Cancelada',
} as const
export type SituacaoApolice = keyof typeof SITUACOES_APOLICE
export const TOM_SITUACAO: Record<SituacaoApolice, TomStatus> = {
  proposta: 'neutro',
  emitida: 'destaque',
  vigente: 'ok',
  vencida: 'erro',
  renovada: 'neutro',
  cancelada: 'neutro',
}
export const TIPOS_ENDOSSO = {
  inclusao_item: 'Inclusão de item',
  exclusao_item: 'Exclusão de item',
  substituicao_veiculo: 'Substituição de veículo',
  alteracao_cobertura: 'Alteração de cobertura',
  alteracao_cadastral: 'Alteração cadastral',
  alteracao_vigencia: 'Alteração de vigência',
  cancelamento: 'Cancelamento',
  outro: 'Outro',
} as const
export type TipoEndosso = keyof typeof TIPOS_ENDOSSO
export const STATUS_ENDOSSO = {
  solicitado: 'Solicitado',
  enviado: 'Enviado à seguradora',
  emitido: 'Emitido',
  recusado: 'Recusado',
} as const
export const TOM_ENDOSSO: Record<keyof typeof STATUS_ENDOSSO, TomStatus> = {
  solicitado: 'neutro',
  enviado: 'atencao',
  emitido: 'ok',
  recusado: 'erro',
}
export const STATUS_AVERBACAO = {
  aberta: 'Aberta',
  faturada: 'Faturada (boleto)',
  paga: 'Paga',
  cancelada: 'Cancelada',
} as const

export const chaves = <T extends Record<string, unknown>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]

// ------------------------------------------------------------------------------------
// Campos
// ------------------------------------------------------------------------------------
const data = (obrigatoria: boolean, msg = 'Data inválida (dd/mm/aaaa).') =>
  z.preprocess(
    vazioParaNull,
    (obrigatoria ? z.string({ error: 'Informe a data.' }) : z.string().nullable()).transform(
      (v, ctx) => {
        if (v === null) return null
        const iso = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : dataBrParaIso(v)
        if (!iso) ctx.addIssue({ code: 'custom', message: msg })
        return iso ?? ''
      },
    ),
  )
export const dataObrigatoria = data(true) as z.ZodType<string>
export const dataOpcional = data(false) as z.ZodType<string | null>

export const moeda = (msg = 'Valor inválido.') =>
  z.preprocess(
    (v) => {
      const t = vazioParaNull(v)
      if (t === null) return 0
      return typeof t === 'string' ? (moedaParaNumero(t) ?? Number.NaN) : t
    },
    z.number({ error: msg }).min(0, msg),
  )

/** Valor que pode ser negativo (restituição no endosso): "-R$ 50,00" ou "R$ -50,00". */
const moedaComSinal = z.preprocess(
  (v) => {
    const t = vazioParaNull(v)
    if (t === null) return 0
    if (typeof t !== 'string') return t
    const negativo = t.includes('-')
    const n = moedaParaNumero(t.replace('-', ''))
    return n === null ? Number.NaN : negativo ? -n : n
  },
  z.number({ error: 'Valor inválido.' }),
)

export const moedaOpcional = z.preprocess(
  (v) => {
    const t = vazioParaNull(v)
    return typeof t === 'string' ? (moedaParaNumero(t) ?? Number.NaN) : t
  },
  z.number({ error: 'Valor inválido.' }).min(0).nullable(),
)

export const percentual = z.preprocess(
  (v) => {
    const t = vazioParaNull(v)
    return typeof t === 'string' ? Number(t.replace('%', '').replace(',', '.').trim()) : t
  },
  z
    .number({ error: 'Informe um número.' })
    .min(0, 'Mínimo 0%.')
    .max(100, 'Máximo 100%.')
    .nullable(),
)
export const uuidOpcional = z.preprocess(vazioParaNull, z.uuid().nullable())

// ------------------------------------------------------------------------------------
// Apólice
// ------------------------------------------------------------------------------------
export const corretorDivisaoSchema = z.object({
  corretor_id: z.uuid(),
  percentual: z.number().gt(0).max(100),
})

export const apoliceSchema = z
  .object({
    cliente_id: z.uuid('Escolha o cliente.'),
    seguradora_id: z.uuid('Escolha a seguradora.'),
    ramo_id: z.uuid('Escolha o ramo.'),
    produto_id: uuidOpcional,
    parceiro_id: uuidOpcional,
    numero_apolice: textoOpcional(60),
    numero_proposta: textoOpcional(60),
    tipo: z.enum(chaves(TIPOS_APOLICE)),
    inicio_vigencia: dataObrigatoria,
    fim_vigencia: dataObrigatoria,
    emitida_em: dataOpcional,
    premio_liquido: moeda(),
    percentual_iof: percentual,
    outros_adicionais: moeda(),
    forma_pagamento: z.preprocess(vazioParaNull, z.enum(chaves(FORMAS_PAGAMENTO)).nullable()),
    comissao_recebimento: z.preprocess(
      (v) => vazioParaNull(v) ?? 'via_uniforte',
      z.enum(chaves(RECEBIMENTO_COMISSAO)),
    ),
    comissao_pagamento: z.preprocess(
      (v) => vazioParaNull(v) ?? 'a_vista',
      z.enum(chaves(PAGAMENTO_COMISSAO)),
    ),
    qtd_parcelas: z.preprocess(
      (v) => Number(vazioParaNull(v) ?? 1),
      z.number().int().min(1, 'Mínimo 1.').max(24, 'Máximo 24.'),
    ),
    percentual_comissao: percentual,
    percentual_parceiro: z
      .preprocess((v) => (vazioParaNull(v) === null ? 0 : v), percentual)
      .transform((v) => v ?? 0),
    apolice_anterior_id: uuidOpcional,
    observacoes: textoOpcional(3000),
    corretores: z.preprocess(
      (v) => {
        try {
          return typeof v === 'string' ? JSON.parse(v) : v
        } catch {
          return []
        }
      },
      z.array(corretorDivisaoSchema).min(1, 'Informe ao menos um corretor.'),
    ),
  })
  .superRefine((a, ctx) => {
    if (a.inicio_vigencia && a.fim_vigencia && a.fim_vigencia < a.inicio_vigencia) {
      ctx.addIssue({
        code: 'custom',
        path: ['fim_vigencia'],
        message: 'O fim da vigência é antes do início.',
      })
    }
    const soma =
      Math.round(
        (a.corretores.reduce((s, c) => s + c.percentual, 0) + a.percentual_parceiro) * 100,
      ) / 100
    if (soma !== 100)
      ctx.addIssue({
        code: 'custom',
        path: ['corretores'],
        message: `A divisão precisa somar 100% (hoje soma ${String(soma).replace('.', ',')}%).`,
      })
    if (new Set(a.corretores.map((c) => c.corretor_id)).size !== a.corretores.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['corretores'],
        message: 'O mesmo corretor aparece duas vezes.',
      })
    }
  })
  .transform((a) => ({ ...a, iof: valorIof(a.premio_liquido, a.percentual_iof) }))
export type DadosApolice = z.infer<typeof apoliceSchema>

// ------------------------------------------------------------------------------------
// Itens, coberturas, averbações, endossos
// ------------------------------------------------------------------------------------
export const itemSchema = z.object({
  apolice_id: z.uuid(),
  bem_id: uuidOpcional,
  descricao: z.string().trim().min(1, 'Descreva o item.').max(200),
  dados: z.preprocess(() => ({}), z.record(z.string(), z.unknown())),
})

export const coberturaSchema = z.object({
  apolice_id: z.uuid(),
  item_id: uuidOpcional,
  nome: z.string().trim().min(1, 'Informe a cobertura.').max(160),
  lmi: moedaOpcional,
  franquia: textoOpcional(120),
  premio: moedaOpcional,
})

/** Competência no formato mm/aaaa (ou aaaa-mm-dd) → primeiro dia do mês (aaaa-mm-01). */
export const competenciaSchema = z
  .string({ error: 'Informe a competência.' })
  .trim()
  .transform((v, ctx) => {
    const br = /^(\d{1,2})\/(\d{4})$/.exec(v)
    const iso = /^(\d{4})-(\d{2})/.exec(v)
    const mes = br ? Number(br[1]) : iso ? Number(iso[2]) : 0
    const ano = br ? Number(br[2]) : iso ? Number(iso[1]) : 0
    if (!(mes >= 1 && mes <= 12 && ano >= 2000 && ano <= 2100)) {
      ctx.addIssue({ code: 'custom', message: 'Competência inválida (mm/aaaa).' })
      return ''
    }
    return `${ano}-${String(mes).padStart(2, '0')}-01`
  })

export const averbacaoSchema = z.object({
  apolice_id: z.uuid(),
  competencia: competenciaSchema,
  qtd_embarques: z.preprocess(
    (v) => (vazioParaNull(v) === null ? null : Number(v)),
    z.number().int().min(0).nullable(),
  ),
  importancia_segurada: moedaOpcional,
  premio_liquido: moeda(),
  iof: moeda(),
  vencimento: dataOpcional,
  percentual_comissao: percentual,
  status: z.enum(chaves(STATUS_AVERBACAO)),
  observacoes: textoOpcional(1000),
})

export const endossoSchema = z
  .object({
    apolice_id: z.uuid(),
    numero_endosso: textoOpcional(60),
    tipo: z.enum(chaves(TIPOS_ENDOSSO), { error: 'Escolha o tipo.' }),
    data_emissao: dataOpcional,
    inicio_efeito: dataOpcional,
    descricao: textoOpcional(2000),
    premio_endosso: moedaComSinal,
    iof: moeda(),
    percentual_comissao: percentual,
    status: z.enum(chaves(STATUS_ENDOSSO)),
    // Campos das mudanças (usados conforme o tipo)
    item_id: uuidOpcional,
    novo_bem_id: uuidOpcional,
    nova_descricao: textoOpcional(200),
    cobertura_id: uuidOpcional,
    cob_nome: textoOpcional(160),
    cob_lmi: moedaOpcional,
    cob_franquia: textoOpcional(120),
    cob_premio: moedaOpcional,
    cob_item_id: uuidOpcional,
    novo_fim_vigencia: dataOpcional,
    data_cancelamento: dataOpcional,
  })
  .superRefine((e, ctx) => {
    const exigir = (cond: boolean, campo: string, msg: string) =>
      cond || ctx.addIssue({ code: 'custom', path: [campo], message: msg })
    if (e.tipo === 'exclusao_item' || e.tipo === 'substituicao_veiculo')
      exigir(!!e.item_id, 'item_id', 'Escolha o item.')
    if (e.tipo === 'inclusao_item' || e.tipo === 'substituicao_veiculo')
      exigir(
        !!(e.novo_bem_id || e.nova_descricao),
        'nova_descricao',
        'Escolha o bem ou descreva o novo item.',
      )
    if (e.tipo === 'alteracao_cobertura')
      exigir(!!(e.cobertura_id || e.cob_nome), 'cob_nome', 'Escolha a cobertura ou informe a nova.')
    if (e.tipo === 'alteracao_vigencia')
      exigir(!!e.novo_fim_vigencia, 'novo_fim_vigencia', 'Informe o novo fim da vigência.')
  })
  .transform((e) => {
    const mudancas: Record<string, unknown> = {}
    if (e.tipo === 'exclusao_item' || e.tipo === 'substituicao_veiculo')
      mudancas.item_id = e.item_id
    if (e.tipo === 'inclusao_item' || e.tipo === 'substituicao_veiculo')
      mudancas.novo_item = { bem_id: e.novo_bem_id, descricao: e.nova_descricao ?? '' }
    if (e.tipo === 'alteracao_cobertura') {
      if (e.cobertura_id) mudancas.cobertura_id = e.cobertura_id
      if (e.cob_nome)
        mudancas.nova_cobertura = {
          nome: e.cob_nome,
          lmi: e.cob_lmi,
          franquia: e.cob_franquia,
          premio: e.cob_premio,
          item_id: e.cob_item_id,
        }
    }
    if (e.tipo === 'alteracao_vigencia') mudancas.fim_vigencia = e.novo_fim_vigencia
    if (e.tipo === 'cancelamento')
      mudancas.data_cancelamento = e.data_cancelamento ?? e.inicio_efeito
    return {
      apolice_id: e.apolice_id,
      numero_endosso: e.numero_endosso,
      tipo: e.tipo,
      data_emissao: e.data_emissao,
      inicio_efeito: e.inicio_efeito,
      descricao: e.descricao,
      premio_endosso: e.premio_endosso,
      iof: e.iof,
      percentual_comissao: e.percentual_comissao,
      status: e.status,
      mudancas,
    }
  })

// ------------------------------------------------------------------------------------
// Cálculos (iguais aos do banco; usados na tela antes de salvar)
// ------------------------------------------------------------------------------------
const r2 = (v: number) => Math.round(v * 100) / 100

/** Valor do IOF = prêmio líquido × % do IOF (arredondado em centavos). */
export function valorIof(premioLiquido: number, percentualIof: number | null) {
  return r2((premioLiquido * (percentualIof ?? 0)) / 100)
}

export function premioTotal(v: { premio_liquido: number; iof: number; outros_adicionais: number }) {
  return r2(v.premio_liquido + v.iof + v.outros_adicionais)
}

/** Comissão total (sobre o líquido, nunca o IOF) e a parte de cada um, em % da comissão total. */
export function dividirComissao(
  premioLiquido: number,
  percComissao: number | null,
  percParceiro: number,
  corretores: { id: string; percentual: number }[],
) {
  const total = r2((premioLiquido * (percComissao ?? 0)) / 100)
  const parceiro = r2((total * percParceiro) / 100)
  const partes = corretores.map((c) => ({ id: c.id, valor: r2((total * c.percentual) / 100) }))
  const soma = r2(parceiro + partes.reduce((s, p) => s + p.valor, 0))
  const somaPct = r2(percParceiro + corretores.reduce((s, c) => s + c.percentual, 0))
  if (partes.length && somaPct === 100 && soma !== total)
    partes[0].valor = r2(partes[0].valor + total - soma)
  return { total, parceiro, corretores: partes }
}

/** Mesma regra do banco (public.situacao). */
export function calcularSituacao(
  a: {
    cancelada_em: string | null
    numero_apolice: string | null
    emitida_em: string | null
    inicio_vigencia: string
    fim_vigencia: string
  },
  temRenovacao: boolean,
  hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
): SituacaoApolice {
  if (a.cancelada_em) return 'cancelada'
  if (!a.numero_apolice && !a.emitida_em) return 'proposta'
  if (hoje < a.inicio_vigencia) return 'emitida'
  if (hoje <= a.fim_vigencia) return 'vigente'
  return temRenovacao ? 'renovada' : 'vencida'
}

/** Fim de vigência sugerido: um ano depois do início. */
export function fimSugerido(inicioIso: string) {
  const d = new Date(`${inicioIso}T12:00:00Z`)
  d.setUTCFullYear(d.getUTCFullYear() + 1)
  return d.toISOString().slice(0, 10)
}
