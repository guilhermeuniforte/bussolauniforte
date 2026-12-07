import { envServidor } from '@/lib/env'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { heartbeatSchema, paraLinha, tokenValido } from '@/features/backup/heartbeat'

/**
 * POST /api/backup/heartbeat
 * Recebe o aviso de cada backup (máquina local diária e GitHub semanal).
 * Autenticação: cabeçalho "Authorization: Bearer <BACKUP_HEARTBEAT_TOKEN>".
 */
export async function POST(request: Request) {
  const autorizacao = request.headers.get('authorization')
  if (!autorizacao) return Response.json({ erro: 'não autorizado' }, { status: 401 })
  if (!tokenValido(autorizacao, envServidor('BACKUP_HEARTBEAT_TOKEN'))) {
    return Response.json({ erro: 'não autorizado' }, { status: 401 })
  }

  const corpo = heartbeatSchema.safeParse(await request.json().catch(() => null))
  if (!corpo.success) {
    return Response.json({ erro: 'dados inválidos', detalhes: corpo.error.issues }, { status: 400 })
  }

  const { error } = await criarClienteServico()
    .from('backups_execucoes')
    .insert(paraLinha(corpo.data))
  if (error) {
    return Response.json({ erro: 'falha ao registrar' }, { status: 500 })
  }

  return Response.json({ ok: true })
}
