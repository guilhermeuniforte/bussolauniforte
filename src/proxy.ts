import type { NextRequest } from 'next/server'
import { atualizarSessao, redirecionarComCookies } from '@/lib/supabase/sessao-proxy'
import { ehRotaPublica } from '@/features/auth/rotas'

/**
 * Proteção de rotas (Next.js 16: proxy.ts, o antigo middleware).
 * - Sem sessão: só as páginas públicas; o resto vai para /entrar.
 * - Com sessão: /entrar leva direto para o início.
 * A checagem de "usuário ativo" e de admin acontece no servidor de cada página e no RLS.
 */
export async function proxy(request: NextRequest) {
  const { resposta, usuarioId } = await atualizarSessao(request)
  const { pathname, search } = request.nextUrl

  if (!usuarioId && !ehRotaPublica(pathname)) {
    const destino = new URL('/entrar', request.url)
    if (pathname !== '/') destino.searchParams.set('proxima', pathname + search)
    return redirecionarComCookies(destino, resposta)
  }

  if (usuarioId && pathname === '/entrar') {
    return redirecionarComCookies(new URL('/', request.url), resposta)
  }

  return resposta
}

export const config = {
  // Não passa pelas rotas de API (cada uma tem a própria autenticação), arquivos estáticos e ícones.
  matcher: [
    '/((?!api/|_next/static|_next/image|favicon.ico|manifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
