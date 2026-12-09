import 'server-only'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'

/** Confere o cabeçalho x-rotina-segredo (chamadas do pg_cron). Devolve o cliente com a chave secreta. */
export async function autorizarRotina(request: Request) {
  const segredo = request.headers.get('x-rotina-segredo')
  if (!segredo) return null
  const db = criarClienteServico()
  const { data: valido } = await db.rpc('conferir_segredo_rotina', { p_segredo: segredo })
  return valido ? db : null
}

export const naoAutorizado = () => Response.json({ erro: 'não autorizado' }, { status: 401 })

/** Texto curto do erro, sem dados pessoais (para o registro). */
export const erroCurto = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(/\S+@\S+/g, '[e-mail]').slice(0, 300)

type Db = NonNullable<Awaited<ReturnType<typeof autorizarRotina>>>

/** Envia só se ainda não saiu (o pg_cron pode repetir a chamada). */
export async function enviarUmaVez(db: Db, chave: string, enviar: () => Promise<number>) {
  const { data: ja } = await db
    .from('emails_saida')
    .select('id, enviado_em, tentativas')
    .eq('chave', chave)
    .maybeSingle()
  if (ja?.enviado_em) return 'já enviado'
  const tipo = chave.startsWith('renovacoes:') ? 'renovacoes_mensal' : 'resumo_diario'
  const agora = new Date().toISOString()
  try {
    const n = await enviar()
    await db.from('emails_saida').upsert(
      {
        chave,
        tipo,
        enviado_em: agora,
        destinatarios: n,
        tentativas: (ja?.tentativas ?? 0) + 1,
        ultima_tentativa_em: agora,
        erro: null,
      },
      { onConflict: 'chave' },
    )
    return 'enviado'
  } catch (e) {
    await db.from('emails_saida').upsert(
      {
        chave,
        tipo,
        tentativas: (ja?.tentativas ?? 0) + 1,
        ultima_tentativa_em: agora,
        erro: erroCurto(e),
      },
      { onConflict: 'chave' },
    )
    return `erro: ${erroCurto(e)}`
  }
}
