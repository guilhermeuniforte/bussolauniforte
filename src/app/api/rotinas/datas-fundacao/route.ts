import { consultarCnpjServidor } from '@/integrations/dados-publicos/cnpj-servidor'
import { dataIsoValida } from '@/features/clientes/aniversarios'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'

export const maxDuration = 60

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

/**
 * POST /api/rotinas/datas-fundacao — chamado pelo pg_cron a cada 10 minutos enquanto houver empresa
 * sem data de fundação. Consulta poucas por vez (consulta gratuita tem limite de uso).
 * Autenticação: cabeçalho x-rotina-segredo.
 */
export async function POST(request: Request) {
  const segredo = request.headers.get('x-rotina-segredo')
  if (!segredo) return Response.json({ erro: 'não autorizado' }, { status: 401 })
  const db = criarClienteServico()
  const { data: valido } = await db.rpc('conferir_segredo_rotina', { p_segredo: segredo })
  if (!valido) return Response.json({ erro: 'não autorizado' }, { status: 401 })

  const prazo = Date.now() + 45_000
  const { data: empresas } = await db.rpc('empresas_sem_fundacao', { p_limite: 15 })
  let achadas = 0
  let consultadas = 0
  for (const e of empresas ?? []) {
    if (Date.now() > prazo) break
    const dados = await consultarCnpjServidor(e.documento)
    consultadas++
    const data = dataIsoValida(dados?.dataAbertura ?? null)
    if (data) achadas++
    await db.rpc('gravar_fundacao', { p_cliente: e.id, p_data: data })
    await esperar(1200)
  }
  await db.from('rotinas_execucoes').insert({
    rotina: 'datas_fundacao',
    concluido_em: new Date().toISOString(),
    status: 'sucesso',
    detalhes: { consultadas, achadas },
  })
  return Response.json({ ok: true, consultadas, achadas })
}
