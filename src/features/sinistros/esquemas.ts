import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'
import {
  chaves,
  dataObrigatoria,
  dataOpcional,
  moedaOpcional,
  uuidOpcional,
} from '@/features/apolices/esquemas'

export const ETAPAS_SINISTRO = {
  comunicado: 'Comunicado',
  aberto: 'Aberto na seguradora',
  documentacao: 'Documentação',
  regulacao: 'Regulação / vistoria',
  aprovado: 'Aprovado',
  indenizado: 'Indenizado',
  negado: 'Negado',
  encerrado: 'Encerrado',
} as const
export type EtapaSinistro = keyof typeof ETAPAS_SINISTRO
export const ETAPAS_FLUXO_SINISTRO: EtapaSinistro[] = [
  'comunicado',
  'aberto',
  'documentacao',
  'regulacao',
  'aprovado',
  'indenizado',
]
export const ETAPAS_FINAIS_SINISTRO: EtapaSinistro[] = ['indenizado', 'negado', 'encerrado']
export const TOM_ETAPA_SINISTRO: Record<EtapaSinistro, TomStatus> = {
  comunicado: 'atencao',
  aberto: 'destaque',
  documentacao: 'atencao',
  regulacao: 'destaque',
  aprovado: 'ok',
  indenizado: 'ok',
  negado: 'erro',
  encerrado: 'neutro',
}

export const STATUS_CHECKLIST = {
  pendente: 'Pendente',
  recebido: 'Recebido',
  enviado: 'Enviado à seguradora',
  dispensado: 'Não se aplica',
} as const
export type StatusChecklist = keyof typeof STATUS_CHECKLIST
export const TOM_CHECKLIST: Record<StatusChecklist, TomStatus> = {
  pendente: 'atencao',
  recebido: 'destaque',
  enviado: 'ok',
  dispensado: 'neutro',
}

const vazio = (v: unknown) =>
  v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v
const textoOpcional = (max: number) =>
  z.preprocess(vazio, z.string().trim().max(max, `Máximo de ${max} caracteres.`).nullable())
const hora = z.preprocess(
  vazio,
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (hh:mm).')
    .nullable(),
)
const caixa = z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean())

export const sinistroSchema = z
  .object({
    apolice_id: z.uuid({ error: 'Escolha a apólice.' }),
    item_id: uuidOpcional,
    tipo_sinistro_id: z.uuid({ error: 'Escolha o tipo.' }),
    responsavel_id: z.uuid({ error: 'Escolha o responsável.' }),
    numero_sinistro: textoOpcional(60),
    etapa: z.enum(chaves(ETAPAS_SINISTRO)),
    data_ocorrencia: dataObrigatoria,
    hora_ocorrencia: hora,
    local_ocorrencia: textoOpcional(300),
    descricao: textoOpcional(5000),
    terceiros: textoOpcional(2000),
    data_aviso_seguradora: dataOpcional,
    regulador: textoOpcional(200),
    oficina: textoOpcional(200),
    valor_prejuizo: moedaOpcional,
    valor_franquia: moedaOpcional,
    valor_indenizado: moedaOpcional,
    data_pagamento: dataOpcional,
    motivo_negativa: textoOpcional(1000),
  })
  .superRefine((d, ctx) => {
    if (d.etapa === 'negado' && !d.motivo_negativa)
      ctx.addIssue({
        code: 'custom',
        path: ['motivo_negativa'],
        message: 'Informe o motivo da negativa.',
      })
    if (d.etapa === 'indenizado' && !d.valor_indenizado)
      ctx.addIssue({
        code: 'custom',
        path: ['valor_indenizado'],
        message: 'Informe o valor indenizado.',
      })
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
      new Date(),
    )
    if (d.data_ocorrencia > hoje)
      ctx.addIssue({
        code: 'custom',
        path: ['data_ocorrencia'],
        message: 'A data da ocorrência está no futuro.',
      })
  })
export type DadosSinistro = z.infer<typeof sinistroSchema>

export const etapaSinistroSchema = z
  .object({
    id: z.uuid(),
    etapa: z.enum(chaves(ETAPAS_SINISTRO)),
    motivo_negativa: z.preprocess(vazio, z.string().trim().max(1000).nullable().optional()),
    valor_indenizado: z.number().min(0).nullable().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.etapa === 'negado' && !d.motivo_negativa)
      ctx.addIssue({
        code: 'custom',
        path: ['motivo_negativa'],
        message: 'Informe o motivo da negativa.',
      })
  })

export const tipoSinistroSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(80),
  ordem: z.preprocess(
    (v) => (vazio(v) === null ? 100 : Number(v)),
    z.number().int().min(0).max(9999),
  ),
  ramos: z.preprocess(
    (v) => (typeof v === 'string' ? (v ? JSON.parse(v) : []) : (v ?? [])),
    z.array(z.uuid()).max(50),
  ),
  ativo: caixa,
})

export const itemModeloSchema = z.object({
  tipo_sinistro_id: z.uuid(),
  documento: z.string().trim().min(2, 'Descreva o documento.').max(160),
  obrigatorio: caixa,
})

/** Progresso do checklist (dispensados não contam). */
export function progressoChecklist(itens: { status: string; obrigatorio: boolean }[]) {
  const validos = itens.filter((i) => i.status !== 'dispensado')
  const ok = validos.filter((i) => i.status === 'recebido' || i.status === 'enviado').length
  const pendentesObrigatorios = validos.filter(
    (i) => i.status === 'pendente' && i.obrigatorio,
  ).length
  return {
    total: validos.length,
    ok,
    pendentesObrigatorios,
    percentual: validos.length ? Math.round((100 * ok) / validos.length) : 0,
  }
}
