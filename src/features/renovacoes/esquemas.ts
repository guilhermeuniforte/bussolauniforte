import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'

export const ETAPAS_RENOVACAO = {
  a_iniciar: 'A iniciar',
  em_cotacao: 'Em cotação',
  proposta_enviada: 'Proposta enviada',
  renovada: 'Renovada',
  perdida: 'Perdida',
  nao_renovar: 'Não renovar',
} as const
export type EtapaRenovacao = keyof typeof ETAPAS_RENOVACAO
export const ETAPAS_ABERTAS: EtapaRenovacao[] = ['a_iniciar', 'em_cotacao', 'proposta_enviada']

export const TOM_ETAPA: Record<EtapaRenovacao, TomStatus> = {
  a_iniciar: 'neutro',
  em_cotacao: 'atencao',
  proposta_enviada: 'destaque',
  renovada: 'ok',
  perdida: 'erro',
  nao_renovar: 'neutro',
}

export const MOTIVOS_PERDA = {
  preco: 'Preço',
  concorrencia: 'Concorrência',
  cliente_desistiu: 'Cliente desistiu',
  vendeu_bem: 'Vendeu o bem',
  outro: 'Outro',
} as const
export type MotivoPerda = keyof typeof MOTIVOS_PERDA

const chaves = <T extends Record<string, string>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]

export const etapaSchema = z
  .object({
    id: z.uuid(),
    etapa: z.enum(chaves(ETAPAS_RENOVACAO), { error: 'Escolha a etapa.' }),
    motivo_perda: z.preprocess(
      (v) => (v === '' ? null : v),
      z.enum(chaves(MOTIVOS_PERDA)).nullable().optional(),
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
  .transform((d) => ({ ...d, motivo_perda: d.etapa === 'perdida' ? d.motivo_perda : null }))

export const observacoesSchema = z.object({
  id: z.uuid(),
  observacoes: z
    .string()
    .trim()
    .max(3000, 'Máximo de 3.000 caracteres.')
    .transform((v) => v || null),
})

/** "Vence hoje", "vence amanhã", "vence em 12 dias", "venceu há 3 dias". */
export function textoPrazo(dias: number) {
  if (dias === 0) return 'Vence hoje'
  if (dias === 1) return 'Vence amanhã'
  if (dias > 1) return `Vence em ${dias} dias`
  if (dias === -1) return 'Venceu ontem'
  return `Venceu há ${-dias} dias`
}

export function tomPrazo(dias: number, etapa: string): TomStatus {
  if (!ETAPAS_ABERTAS.includes(etapa as EtapaRenovacao)) return 'neutro'
  if (dias < 0) return 'erro'
  if (dias <= 15) return 'atencao'
  return 'neutro'
}

/** Primeiro dia do mês (aaaa-mm-01) a partir de "aaaa-mm"; inválido → null. */
export function mesParaData(mes: string | null | undefined) {
  if (!mes || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return null
  return `${mes}-01`
}

export function nomeMes(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  const nome = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(a, m - 1, 1)),
  )
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${a}`
}

export function deslocarMes(mes: string, delta: number) {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
