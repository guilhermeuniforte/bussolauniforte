import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { COOKIE_OUTLOOK, gerarPkce, urlAutorizacao } from '@/integrations/email/outlook/microsoft'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

/** GET /api/integracoes/outlook/conectar — leva o usuário logado ao login da Microsoft. */
export async function GET(request: Request) {
  const origem = new URL(request.url).origin
  const supabase = await criarClienteServidor()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(`${origem}/entrar?proxima=/configuracoes/integracoes`)

  let destino: string
  const { estado, verificador, desafio } = gerarPkce()
  try {
    destino = urlAutorizacao({
      estado,
      desafio,
      retorno: `${origem}/api/integracoes/outlook/retorno`,
      email: user.email,
    })
  } catch {
    return NextResponse.redirect(`${origem}/configuracoes/integracoes?outlook=sem-configuracao`)
  }
  ;(await cookies()).set(COOKIE_OUTLOOK, `${estado}.${verificador}`, {
    httpOnly: true,
    secure: origem.startsWith('https'),
    sameSite: 'lax',
    path: '/api/integracoes/outlook',
    maxAge: 600,
  })
  return NextResponse.redirect(destino)
}
