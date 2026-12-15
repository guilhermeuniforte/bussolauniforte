import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'
import { chaves, dataOpcional, moedaOpcional, uuidOpcional } from '@/features/apolices/esquemas'

export const MODALIDADES = {
  consorcio: 'Consórcio',
  credito_garantia_imovel: 'Crédito com garantia de imóvel',
  credito_garantia_veiculo: 'Crédito com garantia de veículo',
  financiamento_imovel: 'Financiamento de imóvel',
  financiamento_veiculo: 'Financiamento de veículo',
  outro: 'Outro',
} as const
export type Modalidade = keyof typeof MODALIDADES

export const BENS = {
  imovel: 'Imóvel',
  veiculo: 'Veículo',
  pesado: 'Pesados (caminhão, máquina)',
  servico: 'Serviços',
  outro: 'Outro',
} as const

export const TIPOS_INSTITUICAO = {
  administradora_consorcio: 'Administradora de consórcio',
  banco: 'Banco',
  financeira: 'Financeira',
  fintech: 'Fintech',
  cooperativa: 'Cooperativa de crédito',
  outro: 'Outro',
} as const

export const BASES_COMISSAO = {
  carta: 'Sobre o valor da carta',
  liberado: 'Sobre o valor liberado',
} as const

export const RECEBIMENTO_CREDITO = {
  via_uniforte: 'Via Uniforte',
  direto_instituicao: 'Direto da instituição',
} as const

export const ETAPAS_OPERACAO = {
  simulacao: 'Simulação',
  documentacao: 'Documentação',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  contratada: 'Contratada',
  contemplada: 'Contemplada',
  liberada: 'Liberada',
  recusada: 'Recusada',
  cancelada: 'Cancelada',
} as const
export type EtapaOperacao = keyof typeof ETAPAS_OPERACAO

export const TOM_ETAPA_OPERACAO: Record<EtapaOperacao, TomStatus> = {
  simulacao: 'neutro',
  documentacao: 'neutro',
  em_analise: 'atencao',
  aprovada: 'destaque',
  contratada: 'ok',
  contemplada: 'ok',
  liberada: 'ok',
  recusada: 'erro',
  cancelada: 'erro',
}

export const ETAPAS_ABERTAS_OPERACAO: EtapaOperacao[] = [
  'simulacao',
  'documentacao',
  'em_analise',
  'aprovada',
]

/** Consórcio: contrata e depois é contemplado. Crédito/financiamento: aprova, contrata e libera. */
export function etapasDaModalidade(modalidade: string): EtapaOperacao[] {
  return modalidade === 'consorcio'
    ? ['simulacao', 'documentacao', 'contratada', 'contemplada', 'cancelada']
    : [
        'simulacao',
        'documentacao',
        'em_analise',
        'aprovada',
        'contratada',
        'liberada',
        'recusada',
        'cancelada',
      ]
}

export const STATUS_COMISSAO_CREDITO = {
  prevista: 'Prevista',
  recebida: 'Recebida',
  divergente: 'Divergente',
  cancelada: 'Cancelada',
} as const
export const TOM_COMISSAO_CREDITO: Record<keyof typeof STATUS_COMISSAO_CREDITO, TomStatus> = {
  prevista: 'neutro',
  recebida: 'ok',
  divergente: 'atencao',
  cancelada: 'erro',
}

// ------------------------------------------------------------------------------------
// Campos
// ------------------------------------------------------------------------------------
const vazio = (v: unknown) =>
  v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v
const textoOpcional = (max: number) =>
  z.preprocess(vazio, z.string().trim().max(max, `Máximo de ${max} caracteres.`).nullable())
const numeroBr = (v: unknown) => {
  const t = vazio(v)
  if (typeof t !== 'string') return t
  const limpo = t.replace('%', '').trim()
  return Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo)
}
/** Percentual com até 3 casas (ex.: "0,75"). */
const percentualOpcional = z.preprocess(
  numeroBr,
  z
    .number({ error: 'Informe um número.' })
    .min(0, 'Mínimo 0%.')
    .max(100, 'Máximo 100%.')
    .nullable(),
)
const inteiroOpcional = (min: number, max: number) =>
  z.preprocess(
    (v) => (vazio(v) === null ? null : Number(v)),
    z
      .number({ error: 'Informe um número.' })
      .int('Número inteiro.')
      .min(min, `Mínimo ${min}.`)
      .max(max, `Máximo ${max}.`)
      .nullable(),
  )
const ativo = z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean())

export const instituicaoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  tipo: z.enum(chaves(TIPOS_INSTITUICAO)),
  cnpj: z.preprocess(
    (v) =>
      typeof v === 'string' ? v.replace(/[^0-9A-Za-z]/g, '').toUpperCase() || null : (v ?? null),
    z
      .string()
      .regex(/^[0-9A-Z]{14}$/, 'CNPJ com 14 caracteres.')
      .nullable(),
  ),
  site: textoOpcional(200),
  portal: textoOpcional(200),
  contato_nome: textoOpcional(120),
  contato_telefone: textoOpcional(30),
  contato_email: z.preprocess(vazio, z.email('E-mail inválido.').nullable()),
  ativa: ativo,
  observacoes: textoOpcional(2000),
})

export const produtoFinanceiroSchema = z.object({
  instituicao_id: z.uuid({ error: 'Escolha a instituição.' }),
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  modalidade: z.enum(chaves(MODALIDADES)),
  bem: z.preprocess(vazio, z.enum(chaves(BENS)).nullable()),
  base_comissao: z.enum(chaves(BASES_COMISSAO)),
  percentual_comissao: percentualOpcional,
  meses_comissao: z.preprocess(
    (v) => (vazio(v) === null ? 1 : Number(v)),
    z.number({ error: 'Informe um número.' }).int().min(1, 'Mínimo 1.').max(60, 'Máximo 60.'),
  ),
  recebimento: z.enum(chaves(RECEBIMENTO_CREDITO)),
  ativo,
  observacoes: textoOpcional(2000),
})

export const corretorOperacaoSchema = z.object({
  corretor_id: z.uuid(),
  percentual: z.number().gt(0).max(100),
})

export const operacaoSchema = z
  .object({
    cliente_id: z.uuid({ error: 'Escolha o cliente.' }),
    produto_id: z.uuid({ error: 'Escolha o produto.' }),
    etapa: z.enum(chaves(ETAPAS_OPERACAO)),
    valor_carta: moedaOpcional,
    valor_solicitado: moedaOpcional,
    valor_liberado: moedaOpcional,
    prazo_meses: inteiroOpcional(1, 600),
    valor_parcela: moedaOpcional,
    taxa: percentualOpcional,
    grupo: textoOpcional(30),
    cota: textoOpcional(30),
    numero_contrato: textoOpcional(60),
    data_contratacao: dataOpcional,
    proxima_assembleia: dataOpcional,
    lance_percentual: percentualOpcional,
    data_liberacao: dataOpcional,
    bem_id: uuidOpcional,
    garantia: textoOpcional(300),
    base_comissao: z.enum(chaves(BASES_COMISSAO)),
    percentual_comissao: percentualOpcional,
    meses_comissao: z.preprocess(
      (v) => (vazio(v) === null ? 1 : Number(v)),
      z.number({ error: 'Informe um número.' }).int().min(1, 'Mínimo 1.').max(60, 'Máximo 60.'),
    ),
    recebimento: z.enum(chaves(RECEBIMENTO_CREDITO)),
    percentual_parceiro: z.preprocess(
      (v) => (vazio(v) === null ? 0 : numeroBr(v)),
      z.number({ error: 'Informe um número.' }).min(0, 'Mínimo 0%.').max(100, 'Máximo 100%.'),
    ),
    motivo: textoOpcional(300),
    observacoes: textoOpcional(3000),
    corretores: z.preprocess(
      (v) => (typeof v === 'string' ? JSON.parse(v || '[]') : v),
      z.array(corretorOperacaoSchema).min(1, 'Informe ao menos um corretor.'),
    ),
  })
  .superRefine((d, ctx) => {
    const soma =
      Math.round(
        (d.corretores.reduce((s, c) => s + c.percentual, 0) + d.percentual_parceiro) * 100,
      ) / 100
    if (soma !== 100)
      ctx.addIssue({
        code: 'custom',
        path: ['corretores'],
        message: `A divisão (corretores + parceiro) precisa somar 100% (hoje soma ${String(soma).replace('.', ',')}%).`,
      })
    if (new Set(d.corretores.map((c) => c.corretor_id)).size !== d.corretores.length)
      ctx.addIssue({
        code: 'custom',
        path: ['corretores'],
        message: 'Corretor repetido na divisão.',
      })
    if ((d.etapa === 'recusada' || d.etapa === 'cancelada') && !d.motivo)
      ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Informe o motivo.' })
    if (d.base_comissao === 'liberado' && d.etapa === 'liberada' && !d.valor_liberado)
      ctx.addIssue({
        code: 'custom',
        path: ['valor_liberado'],
        message: 'Informe o valor liberado.',
      })
    if (
      d.base_comissao === 'carta' &&
      ['contratada', 'contemplada'].includes(d.etapa) &&
      !d.valor_carta
    )
      ctx.addIssue({ code: 'custom', path: ['valor_carta'], message: 'Informe o valor da carta.' })
  })
export type DadosOperacao = z.infer<typeof operacaoSchema>

export const etapaOperacaoSchema = z
  .object({
    id: z.uuid(),
    etapa: z.enum(chaves(ETAPAS_OPERACAO)),
    motivo: z.preprocess(vazio, z.string().trim().max(300).nullable().optional()),
  })
  .superRefine((d, ctx) => {
    if ((d.etapa === 'recusada' || d.etapa === 'cancelada') && !d.motivo)
      ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Informe o motivo.' })
  })

// ------------------------------------------------------------------------------------
// Cálculos (simulador)
// ------------------------------------------------------------------------------------
/** Comissão total prevista: % sobre a carta ou sobre o liberado. */
export function comissaoPrevista(o: {
  base_comissao: string
  valor_carta: number | null
  valor_liberado: number | null
  percentual_comissao: number | null
  percentual_parceiro?: number | null
}) {
  const base = (o.base_comissao === 'carta' ? o.valor_carta : o.valor_liberado) ?? 0
  const bruto = Math.round(base * (o.percentual_comissao ?? 0)) / 100
  const parceiro = Math.round(bruto * (o.percentual_parceiro ?? 0)) / 100
  return { base, bruto, corretora: Math.round((bruto - parceiro) * 100) / 100 }
}

/** Parcela estimada do consórcio: (carta + taxa de administração total) / prazo. */
export function parcelaConsorcio(carta: number, taxaTotal: number, prazo: number) {
  if (!carta || !prazo) return null
  return Math.round(((carta * (1 + (taxaTotal || 0) / 100)) / prazo) * 100) / 100
}

/** Parcela pela tabela Price (juros ao mês em %). */
export function parcelaPrice(valor: number, jurosMes: number, prazo: number) {
  if (!valor || !prazo) return null
  const i = (jurosMes || 0) / 100
  if (i === 0) return Math.round((valor / prazo) * 100) / 100
  return Math.round(((valor * i) / (1 - (1 + i) ** -prazo)) * 100) / 100
}
