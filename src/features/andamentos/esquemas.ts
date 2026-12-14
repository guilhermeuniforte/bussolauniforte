import { z } from 'zod'
import { TIPOS_ANDAMENTO } from './tipos'

export const novoAndamentoSchema = z.object({
  tipo: z.enum(TIPOS_ANDAMENTO, 'Escolha o tipo.'),
  titulo: z.string().trim().min(2, 'Escreva um título.').max(200),
  referencia: z
    .string()
    .trim()
    .min(4, 'Informe o nº da apólice, do sinistro ou o CPF/CNPJ do cliente.')
    .max(120),
  nota: z
    .string()
    .trim()
    .max(600)
    .optional()
    .transform((v) => v || null),
})

export const notaAndamentoSchema = z.object({
  id: z.uuid(),
  texto: z.string().trim().min(2, 'Escreva o andamento.').max(600),
})

export const vincularAndamentoSchema = z.object({
  id: z.uuid(),
  referencia: z
    .string()
    .trim()
    .min(4, 'Informe o nº da apólice, do sinistro ou o CPF/CNPJ.')
    .max(120),
})

export const situacaoAndamentoSchema = z.object({
  id: z.uuid(),
  situacao: z.enum(['aberto', 'encerrado']),
})
