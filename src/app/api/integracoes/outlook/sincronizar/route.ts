import { sincronizarTodos } from '@/integrations/email/outlook/sincronizar'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'

export const maxDuration = 60

/**
 * POST /api/integracoes/outlook/sincronizar — chamado pelo pg_cron a cada 15 minutos.
 * Autenticação: cabeçalho x-rotina-segredo (o mesmo segredo das rotinas, guardado no Vault).
 */
export async function POST(request: Request) {
  const segredo = request.headers.get('x-rotina-segredo')
  if (!segredo) return Response.json({ erro: 'não autorizado' }, { status: 401 })
  const db = criarClienteServico()
  const { data: valido } = await db.rpc('conferir_segredo_rotina', { p_segredo: segredo })
  if (!valido) return Response.json({ erro: 'não autorizado' }, { status: 401 })

  const resultados = await sincronizarTodos()
  const usuarios = Object.values(resultados)
  await db.from('rotinas_execucoes').insert({
    rotina: 'outlook',
    concluido_em: new Date().toISOString(),
    status: usuarios.some((r) => r.erro) ? 'falha' : 'sucesso',
    detalhes: {
      usuarios: usuarios.length,
      enviados: usuarios.reduce((t, r) => t + r.enviados, 0),
      com_erro: usuarios.filter((r) => r.erro).length,
    },
  })
  return Response.json({ ok: true, usuarios: usuarios.length })
}
