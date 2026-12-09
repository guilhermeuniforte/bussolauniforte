import {
  EMAIL_CENTRAL,
  lembreteCentral,
  lembreteCompleto,
  type CompromissoEmail,
} from '@/features/emails/modelos'
import { enviarEmail } from '@/integrations/email/gmail'
import { autorizarRotina, erroCurto, naoAutorizado } from '@/lib/rotinas'

export const maxDuration = 60

type Compromisso = Omit<CompromissoEmail, 'participantes'> & {
  cancelado: boolean
  dono_email: string
  participantes: { nome: string; email: string }[]
}

/**
 * POST /api/rotinas/emails — chamado pelo lembrete da agenda (pg_cron, todo minuto, só quando há
 * lembrete novo). Manda o lembrete por e-mail ao dono e aos participantes, com cópia na central
 * (compromisso particular: na cópia só a hora). Autenticação: cabeçalho x-rotina-segredo.
 */
export async function POST(request: Request) {
  const db = await autorizarRotina(request)
  if (!db) return naoAutorizado()

  const prazo = Date.now() + 45_000
  const { data: fila } = await db
    .from('emails_saida')
    .select('id, compromisso_id, tentativas')
    .eq('tipo', 'lembrete')
    .is('enviado_em', null)
    .lt('tentativas', 5)
    .gte('criado_em', new Date(Date.now() - 3_600_000).toISOString())
    .order('criado_em')
    .limit(20)

  let enviados = 0
  for (const item of fila ?? []) {
    if (Date.now() > prazo) break
    try {
      const { data } = await db.rpc('emails_compromisso', { p_id: item.compromisso_id! })
      const c = data as unknown as Compromisso | null
      if (!c || c.cancelado) {
        await db
          .from('emails_saida')
          .update({
            enviado_em: new Date().toISOString(),
            destinatarios: 0,
            erro: 'compromisso cancelado ou apagado',
          })
          .eq('id', item.id)
        continue
      }
      const dados: CompromissoEmail = { ...c, participantes: c.participantes.map((p) => p.nome) }
      const pessoais = [c.dono_email, ...c.participantes.map((p) => p.email)]
      let n = await enviarEmail(pessoais, lembreteCompleto(dados))
      n += await enviarEmail([EMAIL_CENTRAL], lembreteCentral(dados))
      await db
        .from('emails_saida')
        .update({
          enviado_em: new Date().toISOString(),
          destinatarios: n,
          erro: null,
          tentativas: item.tentativas + 1,
          ultima_tentativa_em: new Date().toISOString(),
        })
        .eq('id', item.id)
      enviados++
    } catch (e) {
      await db
        .from('emails_saida')
        .update({
          tentativas: item.tentativas + 1,
          ultima_tentativa_em: new Date().toISOString(),
          erro: erroCurto(e),
        })
        .eq('id', item.id)
    }
  }
  // Registro enxuto: some com 90 dias.
  await db
    .from('emails_saida')
    .delete()
    .lt('criado_em', new Date(Date.now() - 90 * 86_400_000).toISOString())
  return Response.json({ ok: true, enviados })
}
