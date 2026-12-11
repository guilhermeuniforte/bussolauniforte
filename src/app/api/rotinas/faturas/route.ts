import { processarFilaFaturas } from '@/integrations/email/outlook/emails/faturas'
import { autorizarRotina, erroCurto, naoAutorizado } from '@/lib/rotinas'

export const maxDuration = 60

/**
 * POST /api/rotinas/faturas — fila de e-mails de fatura (Módulo 25.3), chamada pelo pg_cron a
 * cada 5 minutos. Faz a varredura diária das caixas e lê os PDFs da fila.
 * Autenticação: cabeçalho x-rotina-segredo.
 */
export async function POST(request: Request) {
  const db = await autorizarRotina(request)
  if (!db) return naoAutorizado()
  const iniciado = new Date().toISOString()
  try {
    // ?desde=aaaa-mm-dd: varredura pedida à mão (ex.: buscar as faturas desde setembro).
    const desde = new URL(request.url).searchParams.get('desde')
    const r = await processarFilaFaturas(
      Date.now() + 50_000,
      desde && /^\d{4}-\d{2}-\d{2}$/.test(desde) ? desde : null,
    )
    // Só registra rodada que fez algo (são 288 por dia).
    if (r.varridas || r.lidas || r.erros) {
      await db.from('rotinas_execucoes').insert({
        rotina: 'faturas',
        iniciado_em: iniciado,
        concluido_em: new Date().toISOString(),
        status: 'sucesso',
        detalhes: r,
      })
    }
    return Response.json({ ok: true, ...r })
  } catch (e) {
    await db.from('rotinas_execucoes').insert({
      rotina: 'faturas',
      iniciado_em: iniciado,
      concluido_em: new Date().toISOString(),
      status: 'falha',
      detalhes: { erro: erroCurto(e) },
    })
    return Response.json({ ok: false }, { status: 500 })
  }
}
