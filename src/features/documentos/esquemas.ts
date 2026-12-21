import { z } from 'zod'
import { dataBrParaIso } from '@/lib/br/validacoes'
import { LIMITE_ARQUIVO } from '@/lib/storage'
import { textoOpcional, vazioParaNull } from '@/features/cadastros/esquemas'

export const SITUACOES_DOCUMENTO = {
  ativos: 'Ativos',
  vencendo: 'Vencendo (30 dias)',
  vencidos: 'Vencidos',
  lixeira: 'Lixeira',
} as const
export type SituacaoDocumento = keyof typeof SITUACOES_DOCUMENTO

export const dataOpcional = z.preprocess(
  vazioParaNull,
  z
    .string()
    .transform((v, ctx) => {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : dataBrParaIso(v)
      if (!iso) ctx.addIssue({ code: 'custom', message: 'Data inválida (dd/mm/aaaa).' })
      return iso ?? ''
    })
    .nullable(),
)

/** Dados de um arquivo já enviado ao Storage, para registrar o documento (ou nova versão). */
export const registroSchema = z.object({
  documentoId: z.uuid(),
  clienteId: z.uuid(),
  tipoId: z.uuid('Escolha o tipo.'),
  nome: z.string().trim().min(1, 'Informe o nome.').max(200),
  validade: dataOpcional,
  caminho: z.string().regex(/^(r2\/)?clientes\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/v\d+\.[a-z0-9]+$/),
  nomeArquivo: z.string().min(1).max(255),
  tamanho: z.number().int().positive().max(LIMITE_ARQUIVO, 'Arquivo acima de 20 MB.'),
  mime: z.string().min(3),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  novaVersao: z.boolean(),
  apoliceId: z.uuid().nullable().optional(),
  cotacaoId: z.uuid().nullable().optional(),
  operacaoId: z.uuid().nullable().optional(),
  sinistroId: z.uuid().nullable().optional(),
})
export type DadosRegistro = z.input<typeof registroSchema>

export const edicaoSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(200),
  tipo_id: z.uuid('Escolha o tipo.'),
  validade: dataOpcional,
  descricao: textoOpcional(1000),
})

/** Nome sugerido a partir do arquivo: sem extensão, sem "_" e "-" repetidos. */
export function nomeSugerido(nomeArquivo: string) {
  return (
    nomeArquivo
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200) || 'Documento'
  )
}

/** Situação da validade para o selo da lista. */
export function situacaoValidade(
  validade: string | null,
  hojeIso = new Date().toISOString().slice(0, 10),
) {
  if (!validade) return null
  if (validade < hojeIso) return 'vencido' as const
  const limite = new Date(`${hojeIso}T12:00:00Z`)
  limite.setUTCDate(limite.getUTCDate() + 30)
  return validade <= limite.toISOString().slice(0, 10) ? ('vencendo' as const) : ('valido' as const)
}
