import {
  EMAIL_CENTRAL,
  hojeSP,
  periodoRenovacoes,
  renovacoesMensal,
  ultimoDiaDoMes,
} from '@/features/emails/modelos'
import { planilhaRenovacoes } from '@/features/emails/planilha-renovacoes'
import { enviarEmail } from '@/integrations/email/gmail'
import { autorizarRotina, enviarUmaVez, naoAutorizado } from '@/lib/rotinas'

export const maxDuration = 60

/**
 * POST /api/rotinas/renovacoes-mensal — pg_cron dos dias 28 a 31 às 08:00; só envia no último dia
 * do mês (ou com ?forcar=1, para teste). Planilha das renovações dos próximos 3 meses para os
 * corretores ativos e a caixa central.
 */
export async function POST(request: Request) {
  const db = await autorizarRotina(request)
  if (!db) return naoAutorizado()

  const hoje = hojeSP()
  const forcar = new URL(request.url).searchParams.get('forcar') === '1'
  if (!forcar && !ultimoDiaDoMes(hoje))
    return Response.json({ ok: true, enviado: false, motivo: 'não é o último dia do mês' })

  const { inicio, fim } = periodoRenovacoes(hoje)
  const [{ data: linhas }, { data: perfis }] = await Promise.all([
    db.rpc('emails_apolices_vencendo', { p_inicio: inicio, p_fim: fim }),
    db.from('perfis').select('email').eq('ativo', true),
  ])
  const lista = linhas ?? []
  const para = [...(perfis ?? []).map((p) => p.email), EMAIL_CENTRAL]
  const resultado = await enviarUmaVez(
    db,
    `renovacoes:${hoje.slice(0, 7)}${forcar ? `:teste:${Date.now()}` : ''}`,
    async () => {
      const arquivo = await planilhaRenovacoes(lista, inicio, fim)
      return enviarEmail(para, renovacoesMensal(inicio, fim, lista.length), [
        {
          nome: `Renovacoes_${inicio.slice(0, 7)}_a_${fim.slice(0, 7)}.xlsx`,
          conteudo: arquivo,
          tipo: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ])
    },
  )
  return Response.json({ ok: true, resultado, apolices: lista.length, inicio, fim })
}
