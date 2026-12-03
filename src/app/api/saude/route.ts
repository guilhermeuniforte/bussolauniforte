import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { esvaziarLixeiraVencida } from '@/features/documentos/rotinas'

/**
 * Verificação de saúde, usada pelo monitor de disponibilidade e pela rotina diária
 * que mantém o Supabase grátis ativo (ele pausa depois de 7 dias sem uso).
 * GET /api/saude          → só a aplicação
 * GET /api/saude?banco=1  → também consulta o banco e faz a manutenção diária
 *                           (esvazia a lixeira de documentos com mais de 30 dias)
 */
export async function GET(request: Request) {
  const checarBanco = new URL(request.url).searchParams.get('banco') === '1'
  const resposta = {
    ok: true,
    ambiente: process.env.NEXT_PUBLIC_AMBIENTE ?? 'local',
    horario: new Date().toISOString(),
    banco: undefined as 'ok' | 'erro' | undefined,
  }

  if (checarBanco) {
    try {
      const { error } = await criarClienteServico()
        .from('backups_execucoes')
        .select('id', { head: true, count: 'exact' })
      resposta.banco = error ? 'erro' : 'ok'
    } catch {
      resposta.banco = 'erro'
    }
    resposta.ok = resposta.banco === 'ok'
    if (resposta.ok) {
      try {
        await esvaziarLixeiraVencida()
      } catch {
        // manutenção não derruba a verificação de saúde
      }
    }
  }

  return Response.json(resposta, {
    status: resposta.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  })
}
