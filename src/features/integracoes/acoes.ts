'use server'

import { revalidatePath } from 'next/cache'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { sincronizarUsuario } from '@/integrations/email/outlook/sincronizar'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export type EstadoIntegracao = { ok?: boolean; erro?: string; mensagem?: string }

/** "Sincronizar agora": só a conta de quem clicou. */
export async function sincronizarOutlookAgora(): Promise<EstadoIntegracao> {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('integracoes_outlook')
    .select('ativo')
    .eq('usuario_id', perfil.id)
    .maybeSingle()
  if (!data) return { erro: 'Conecte o Outlook primeiro.' }
  const r = await sincronizarUsuario(perfil.id)
  revalidatePath('/configuracoes/integracoes')
  revalidatePath('/agenda', 'layout')
  if (r.erro) return { erro: r.erro }
  const recebidos =
    (r.recebidos.criado ?? 0) + (r.recebidos.atualizado ?? 0) + (r.recebidos.cancelado ?? 0)
  return {
    ok: true,
    mensagem: `Sincronizado: ${r.enviados} enviado(s) ao Outlook, ${recebidos} recebido(s), ${r.apagados} removido(s).`,
  }
}

/** Desconecta a conta de quem clicou (o token sai do cofre). Os compromissos ficam. */
export async function desconectarOutlook(): Promise<EstadoIntegracao> {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('integracoes_outlook').delete().eq('usuario_id', perfil.id)
  if (error) return { erro: 'Não foi possível desconectar. Tente de novo.' }
  revalidatePath('/configuracoes/integracoes')
  return { ok: true }
}
