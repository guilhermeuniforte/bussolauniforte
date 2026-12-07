import { cookies } from 'next/headers'
import { after, NextResponse } from 'next/server'
import {
  COOKIE_OUTLOOK,
  ErroMicrosoft,
  graph,
  podeLerEmails,
  trocarCodigo,
} from '@/integrations/email/outlook/microsoft'
import { sincronizarUsuario } from '@/integrations/email/outlook/sincronizar'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const maxDuration = 60

/** GET /api/integracoes/outlook/retorno — a Microsoft volta para cá depois do login. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const origem = url.origin
  // `motivo` ajuda a diagnosticar (código da Microsoft ou etapa); nunca leva token ou segredo.
  const voltar = (situacao: string, motivo?: string) =>
    NextResponse.redirect(
      `${origem}/configuracoes/integracoes?outlook=${situacao}${motivo ? `&motivo=${encodeURIComponent(motivo.slice(0, 200))}` : ''}`,
    )

  const jar = await cookies()
  const salvo = jar.get(COOKIE_OUTLOOK)?.value ?? ''
  jar.delete({ name: COOKIE_OUTLOOK, path: '/api/integracoes/outlook' })
  const erroMs = url.searchParams.get('error')
  if (erroMs) {
    if (erroMs === 'access_denied') return voltar('negado')
    const aadsts = url.searchParams.get('error_description')?.match(/AADSTS\d+/)?.[0]
    return voltar('erro', aadsts ? `${erroMs} ${aadsts}` : erroMs)
  }
  const [estado, verificador] = salvo.split('.')
  const codigo = url.searchParams.get('code')
  if (!codigo) return voltar('erro', 'sem código de autorização')
  if (!estado || !verificador)
    return voltar('erro', 'login expirou ou cookie bloqueado; clique em Conectar de novo')
  if (url.searchParams.get('state') !== estado) return voltar('erro', 'estado não confere')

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
    if (error) {
      console.error('[outlook] falha ao salvar conexão', error.code, error.message)
      return voltar('erro', `banco ${error.code ?? ''}`.trim())
    }
    // Leitura de e-mails (Módulo 13.1): começa agora, sem ler o passado.
    await criarClienteServico()
      .from('integracoes_outlook')
      .update(
        podeLerEmails(tokens)
          ? { emails_ativo: true, emails_desde: new Date().toISOString(), emails_delta_link: null }
          : { emails_ativo: false },
      )
      .eq('usuario_id', user.id)
  } catch (e) {
    console.error(
      '[outlook] falha no retorno',
      e instanceof ErroMicrosoft ? `${e.status} ${e.codigo} ${e.message}` : e,
    )
    if (e instanceof ErroMicrosoft) {
      const aadsts = e.message.match(/AADSTS\d+/)?.[0]
      return voltar('erro', [e.codigo, aadsts].filter(Boolean).join(' ') || `HTTP ${e.status}`)
    }
    return voltar('erro', e instanceof Error ? e.message : 'erro desconhecido')
  }
  // Primeira sincronização depois de responder (o usuário não espera).
  after(() => sincronizarUsuario(user.id))
  return voltar('conectado')
}
