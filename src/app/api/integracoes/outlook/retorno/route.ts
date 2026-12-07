import { cookies } from 'next/headers'
import { after, NextResponse } from 'next/server'
import { COOKIE_OUTLOOK, graph, trocarCodigo } from '@/integrations/email/outlook/microsoft'
import { sincronizarUsuario } from '@/integrations/email/outlook/sincronizar'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const maxDuration = 60

/** GET /api/integracoes/outlook/retorno — a Microsoft volta para cá depois do login. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const origem = url.origin
  const voltar = (situacao: string) =>
    NextResponse.redirect(`${origem}/configuracoes/integracoes?outlook=${situacao}`)

  const jar = await cookies()
  const salvo = jar.get(COOKIE_OUTLOOK)?.value ?? ''
  jar.delete({ name: COOKIE_OUTLOOK, path: '/api/integracoes/outlook' })
  if (url.searchParams.get('error')) {
    return voltar(url.searchParams.get('error') === 'access_denied' ? 'negado' : 'erro')
  }
  const [estado, verificador] = salvo.split('.')
  const codigo = url.searchParams.get('code')
  if (!codigo || !estado || !verificador || url.searchParams.get('state') !== estado)
    return voltar('erro')

  const supabase = await criarClienteServidor()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(`${origem}/entrar?proxima=/configuracoes/integracoes`)

  try {
    const tokens = await trocarCodigo(
      codigo,
      verificador,
      `${origem}/api/integracoes/outlook/retorno`,
    )
    if (!tokens.refresh_token) return voltar('erro')
    const eu = await graph<{ mail?: string | null; userPrincipalName?: string }>(
      tokens.access_token,
      '/me?$select=mail,userPrincipalName',
    )
    const email = eu?.mail || eu?.userPrincipalName || user.email || ''
    const { error } = await criarClienteServico().rpc('outlook_salvar_conexao', {
      p_usuario: user.id,
      p_email: email,
      p_token: tokens.refresh_token,
    })
    if (error) return voltar('erro')
  } catch {
    return voltar('erro')
  }
  // Primeira sincronização depois de responder (o usuário não espera).
  after(() => sincronizarUsuario(user.id))
  return voltar('conectado')
}
