import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { envPublica } from '@/lib/env'

/**
 * Renova a sessão do Supabase a cada requisição (chamado pelo src/proxy.ts) e devolve
 * o id do usuário logado, se houver. Os cookies renovados vão na resposta.
 */
export async function atualizarSessao(request: NextRequest) {
  const env = envPublica()
  let resposta = NextResponse.next({ request })

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesParaGravar, cabecalhos) {
          cookiesParaGravar.forEach(({ name, value }) => request.cookies.set(name, value))
          resposta = NextResponse.next({ request })
          cookiesParaGravar.forEach(({ name, value, options }) =>
            resposta.cookies.set(name, value, options),
          )
          Object.entries(cabecalhos ?? {}).forEach(([chave, valor]) =>
            resposta.headers.set(chave, valor),
          )
        },
      },
    },
  )

  // Não coloque código entre a criação do cliente e esta chamada.
  const { data } = await supabase.auth.getClaims()
  const usuarioId = (data?.claims?.sub as string | undefined) ?? null

  return { resposta, usuarioId }
}

/** Redireciona mantendo os cookies de sessão renovados. */
export function redirecionarComCookies(destino: URL, base: NextResponse) {
  const redirecionamento = NextResponse.redirect(destino)
  base.cookies.getAll().forEach((c) => redirecionamento.cookies.set(c))
  return redirecionamento
}
