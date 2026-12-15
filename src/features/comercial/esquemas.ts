import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'
import {
  chaves,
  dataOpcional,
  FORMAS_PAGAMENTO,
  moedaOpcional,
  percentual,
  uuidOpcional,
} from '@/features/apolices/esquemas'

export const ETAPAS_FUNIL = {
  lead: 'Lead',
  qualificacao: 'Qualificação',
  cotacao: 'Cotação',
  proposta_enviada: 'Proposta enviada',
  negociacao: 'Negociação',
  ganha: 'Ganha',
  perdida: 'Perdida',
} as const
export type EtapaFunil = keyof typeof ETAPAS_FUNIL
export const ETAPAS_ABERTAS_FUNIL: EtapaFunil[] = [
  'lead',
  'qualificacao',
  'cotacao',
  'proposta_enviada',
  'negociacao',
]
export const TOM_FUNIL: Record<EtapaFunil, TomStatus> = {
  lead: 'neutro',
  qualificacao: 'neutro',
  cotacao: 'atencao',
  proposta_enviada: 'destaque',
  negociacao: 'destaque',
  ganha: 'ok',
  perdida: 'erro',
}

export const TIPOS_OPORTUNIDADE = {
  seguro_novo: 'Seguro novo',
  venda_cruzada: 'Venda cruzada',
  endosso: 'Endosso',
} as const
export const TIPOS_FUNIL = { ...TIPOS_OPORTUNIDADE, renovacao: 'Renovação' } as const

export const ORIGENS_OPORTUNIDADE = {
  indicacao: 'Indicação',
  carteira: 'Carteira (cliente atual)',
  site: 'Site',
  redes_sociais: 'Redes sociais',
  evento: 'Evento',
  prospeccao: 'Prospecção',
  uniforte: 'Uniforte',
  outro: 'Outro',
} as const

export const MOTIVOS_PERDA_OPORTUNIDADE = {
  preco: 'Preço',
  concorrencia: 'Concorrência',
  cliente_desistiu: 'Cliente desistiu',
  sem_retorno: 'Sem retorno do cliente',
  recusa_seguradora: 'Recusa das seguradoras',
  outro: 'Outro',
} as const
export type MotivoPerdaOportunidade = keyof typeof MOTIVOS_PERDA_OPORTUNIDADE

export const STATUS_COTACAO = {
  solicitada: 'Solicitada',
  recebida: 'Recebida',
  recusada: 'Recusada pela seguradora',
  escolhida: 'Escolhida',
  descartada: 'Descartada',
} as const
export type StatusCotacao = keyof typeof STATUS_COTACAO
export const TOM_COTACAO: Record<StatusCotacao, TomStatus> = {
  solicitada: 'neutro',
  recebida: 'destaque',
  recusada: 'erro',
  escolhida: 'ok',
  descartada: 'neutro',
}

const vazio = (v: unknown) =>
  v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v
const textoOpcional = (max: number) =>
  z.preprocess(vazio, z.string().trim().max(max, `Máximo de ${max} caracteres.`).nullable())

/** Prospect criado junto com a oportunidade (quem ainda não é cliente). */
export const prospectSchema = z.object({
  tipo: z.enum(['pf', 'pj']),
  nome: z.string().trim().min(2, 'Informe o nome.').max(160),
  telefone: textoOpcional(30),
  email: z.preprocess(vazio, z.email('E-mail inválido.').nullable()),
})

/** Corretor 1 é obrigatório; 2 e 3 opcionais e sem repetir (D170). */
export const oportunidadeSchema = z
  .object({
    cliente_id: uuidOpcional,
    corretor_id: z.uuid({ error: 'Escolha o corretor 1.' }),
    corretor2_id: uuidOpcional,
    corretor3_id: uuidOpcional,
    ramo_id: uuidOpcional,
    tipo: z.enum(chaves(TIPOS_OPORTUNIDADE)),
    titulo: textoOpcional(160),
    valor_estimado: moedaOpcional,
    data_prevista: dataOpcional,
    proximo_contato: dataOpcional,
    origem: z.preprocess(vazio, z.enum(chaves(ORIGENS_OPORTUNIDADE)).nullable()),
    observacoes: textoOpcional(3000),
  })
  .transform((d) => {
    const c2 = d.corretor2_id && d.corretor2_id !== d.corretor_id ? d.corretor2_id : null
    const c3 =
      d.corretor3_id && d.corretor3_id !== d.corretor_id && d.corretor3_id !== c2
        ? d.corretor3_id
        : null
    // Sem o 2, o 3 sobe para o lugar do 2.
    return { ...d, corretor2_id: c2 ?? c3, corretor3_id: c2 ? c3 : null }
  })
export type DadosOportunidade = z.infer<typeof oportunidadeSchema>

export const etapaOportunidadeSchema = z
  .object({
    id: z.uuid(),
    etapa: z.enum(chaves(ETAPAS_FUNIL)),
    motivo_perda: z.preprocess(
      vazio,
      z.enum(chaves(MOTIVOS_PERDA_OPORTUNIDADE)).nullable().optional(),
    ),
  })
  .superRefine((d, ctx) => {
    if (d.etapa === 'perdida' && !d.motivo_perda)
      ctx.addIssue({
        code: 'custom',
        path: ['motivo_perda'],
        message: 'Informe o motivo da perda.',
      })
  })

export const cotacaoSchema = z
  .object({
    id: uuidOpcional.optional(),
    oportunidade_id: uuidOpcional.optional(),
    renovacao_id: uuidOpcional.optional(),
    seguradora_id: z.uuid({ error: 'Escolha a seguradora.' }),
    produto_id: uuidOpcional,
    numero_cotacao: textoOpcional(60),
    premio_liquido: moedaOpcional,
    premio_total: moedaOpcional,
    forma_pagamento: z.preprocess(vazio, z.enum(chaves(FORMAS_PAGAMENTO)).nullable()),
    qtd_parcelas: z.preprocess(
      (v) => (vazio(v) === null ? null : Number(v)),
      z.number().int().min(1, 'Mínimo 1.').max(24, 'Máximo 24.').nullable(),
    ),
    franquia: textoOpcional(300),
    coberturas: textoOpcional(3000),
    percentual_comissao: percentual,
    validade: dataOpcional,
    status: z.enum(chaves(STATUS_COTACAO)),
    observacoes: textoOpcional(1000),
  })
  .superRefine((d, ctx) => {
    if (!d.oportunidade_id === !d.renovacao_id)
      ctx.addIssue({
        code: 'custom',
        path: ['seguradora_id'],
        message: 'Cotação sem oportunidade.',
      })
    if ((d.status === 'recebida' || d.status === 'escolhida') && !d.premio_total)
      ctx.addIssue({ code: 'custom', path: ['premio_total'], message: 'Informe o prêmio total.' })
    if (d.premio_liquido && d.premio_total && d.premio_liquido > d.premio_total)
      ctx.addIssue({
        code: 'custom',
        path: ['premio_liquido'],
        message: 'O líquido não pode ser maior que o total.',
      })
  })

export const regraSchema = z.object({
  id: uuidOpcional.optional(),
  nome: z.string().trim().min(3, 'Dê um nome à regra.').max(120),
  tem_ramos: z.array(z.uuid()).max(30),
  nao_tem_ramos: z.array(z.uuid()).max(30),
  tipo_cliente: z.preprocess(vazio, z.enum(['pf', 'pj']).nullable()),
  ramo_sugerido_id: z.uuid({ error: 'Escolha o ramo sugerido.' }),
  ativo: z.boolean(),
})

/** Total por coluna do funil e valor ponderado pela probabilidade. */
export function totaisFunil(
  linhas: { etapa: string; valor: number | null; probabilidade: number | null }[],
) {
  const porEtapa = new Map<string, { qtd: number; valor: number }>()
  let ponderado = 0
  for (const l of linhas) {
    const t = porEtapa.get(l.etapa) ?? { qtd: 0, valor: 0 }
    t.qtd++
    t.valor += l.valor ?? 0
    porEtapa.set(l.etapa, t)
    if (ETAPAS_ABERTAS_FUNIL.includes(l.etapa as EtapaFunil))
      ponderado += ((l.valor ?? 0) * (l.probabilidade ?? 0)) / 100
  }
  return { porEtapa, ponderado: Math.round(ponderado * 100) / 100 }
}

/** Mensagem curta do follow-up: "hoje", "amanhã", "atrasado há 2 dias", "em 5 dias". */
export function textoFollowUp(proximo: string | null, hojeIso: string) {
  if (!proximo) return null
  const dias = Math.round((Date.parse(proximo) - Date.parse(hojeIso)) / 86_400_000)
  if (dias === 0) return 'Contato hoje'
  if (dias === 1) return 'Contato amanhã'
  if (dias < 0) return `Contato atrasado há ${-dias} dia(s)`
  return `Contato em ${dias} dias`
}
