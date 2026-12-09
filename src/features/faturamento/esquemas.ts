import { z } from 'zod'
import { SITUACOES_FATURA } from './periodo'

export const marcarFaturasSchema = z.object({
  apolices: z.array(z.uuid()).min(1, 'Escolha ao menos uma fatura.').max(50),
  competencia: z.iso.date().refine((d) => d.endsWith('-01'), 'Competência inválida.'),
  situacao: z.enum(SITUACOES_FATURA),
  observacoes: z.string().trim().max(500).optional().nullable(),
})
