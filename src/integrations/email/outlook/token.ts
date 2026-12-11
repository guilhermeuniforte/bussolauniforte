import 'server-only'
import type { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { ErroMicrosoft, renovarToken, type Tokens } from './microsoft'

type Db = ReturnType<typeof criarClienteServico>

/** Token de acesso do Outlook de um usuário (renova e guarda o refresh token novo, se vier). */
export async function tokensDoUsuario(db: Db, usuarioId: string): Promise<Tokens> {
  const { data: refresh } = await db.rpc('outlook_token', { p_usuario: usuarioId })
  if (!refresh) throw new ErroMicrosoft('Conexão sem token.', 401, 'invalid_grant')
  const tokens = await renovarToken(refresh)
  if (tokens.refresh_token && tokens.refresh_token !== refresh) {
    await db.rpc('outlook_trocar_token', { p_usuario: usuarioId, p_token: tokens.refresh_token })
  }
  return tokens
}
