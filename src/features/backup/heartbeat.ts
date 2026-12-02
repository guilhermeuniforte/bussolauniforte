import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

/** Corpo enviado pela máquina local e pelo backup semanal do GitHub. */
export const heartbeatSchema = z
  .object({
    origem: z.enum(['maquina_local', 'github_semanal']),
    maquina: z.string().max(100).optional(),
    status: z.enum(['sucesso', 'falha']),
    iniciadoEm: z.iso.datetime({ offset: true }),
    concluidoEm: z.iso.datetime({ offset: true }),
    tamanhoBancoBytes: z.number().int().nonnegative().optional(),
    arquivosStorage: z.number().int().nonnegative().optional(),
    restauracaoTestada: z.boolean().default(false),
    mensagem: z.string().max(2000).optional(),
  })
  .refine((d) => new Date(d.concluidoEm) >= new Date(d.iniciadoEm), {
    message: 'concluidoEm deve ser depois de iniciadoEm',
    path: ['concluidoEm'],
  })

export type Heartbeat = z.infer<typeof heartbeatSchema>

/** Compara o token do cabeçalho Authorization em tempo constante. */
export function tokenValido(cabecalho: string | null, esperado: string): boolean {
  if (!cabecalho?.startsWith('Bearer ')) return false
  const recebido = Buffer.from(cabecalho.slice('Bearer '.length))
  const alvo = Buffer.from(esperado)
  return recebido.length === alvo.length && timingSafeEqual(recebido, alvo)
}

/** Converte para as colunas da tabela backups_execucoes. */
export function paraLinha(h: Heartbeat) {
  return {
    origem: h.origem,
    maquina: h.maquina ?? null,
    status: h.status,
    iniciado_em: h.iniciadoEm,
    concluido_em: h.concluidoEm,
    tamanho_banco_bytes: h.tamanhoBancoBytes ?? null,
    arquivos_storage: h.arquivosStorage ?? null,
    restauracao_testada: h.restauracaoTestada,
    mensagem: h.mensagem ?? null,
  }
}
