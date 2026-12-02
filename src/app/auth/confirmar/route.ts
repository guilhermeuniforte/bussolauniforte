import { type NextRequest, NextResponse } from 'next/server'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

/**
 * Link de convite ou de redefinição de senha gerado pelo admin:
 * /auth/confirmar?token_hash=...&type=invite|recovery
 * Valida o token, cria a sessão e leva para "definir senha".
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const tokenHash = searchParams.get('token_hash')
  const tipo = searchParams.get('type')

  if (tokenHash && (tipo === 'invite' || tipo === 'recovery')) {
    const supabase = await criarClienteServidor()
    const { error } = await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })
    if (!error) {
      return NextResponse.redirect(new URL('/definir-senha', request.url))
    }
  }

  return NextResponse.redirect(new URL('/entrar?aviso=link-invalido', request.url))
}
