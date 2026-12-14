import 'server-only'
import { trechoDoEmail } from '@/features/andamentos/trecho-email'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { ErroMicrosoft, graph } from '../microsoft'

/**
 * Em andamento (Módulo 35): completa o trecho dos e-mails que entraram no histórico antes de o
 * Bússola guardar o que foi tratado. Busca o texto na caixa de quem recebeu/enviou e grava só o
 * trecho. E-mail apagado ou sem texto próprio fica com trecho vazio (não tenta de novo).
 */
export async function preencherTrechos(usuarioId: string, token: string, prazo: number) {
  const db = criarClienteServico()
  const { data } = await db.rpc('andamento_movimentos_sem_trecho', {
    p_usuario: usuarioId,
    p_limite: 25,
  })
  let feitos = 0
  for (const m of data ?? []) {
    if (Date.now() >= prazo) break
    const id = m.id_externo.replace(/^(in|out):/, '')
    let trecho = ''
    try {
      const msg = await graph<{ body?: { content?: string }; bodyPreview?: string }>(
        token,
        `/me/messages/${encodeURIComponent(id)}?$select=body,bodyPreview`,
        { cabecalhos: { Prefer: 'outlook.body-content-type="text"' } },
      )
      trecho = trechoDoEmail(msg?.body?.content ?? msg?.bodyPreview)
    } catch (e) {
      if (e instanceof ErroMicrosoft && e.status === 401) throw e
      if (!(e instanceof ErroMicrosoft && (e.status === 404 || e.status === 400))) continue
    }
    await db.rpc('andamento_gravar_trecho', { p_id: m.id, p_trecho: trecho })
    feitos++
  }
  return feitos
}
