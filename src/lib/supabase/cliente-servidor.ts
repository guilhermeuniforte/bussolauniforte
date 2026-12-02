import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { envPublica } from '@/lib/env'
import type { Database } from './database.types'

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Usa a sessão do usuário logado, então o RLS vale (inclusive para o assistente de IA).
 * Crie um cliente novo a cada requisição.
 */
export async function criarClienteServidor() {
  const env = envPublica()
  const cookieStore = await cookies()

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesParaGravar) {
          try {
            cookiesParaGravar.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // Chamado de um Server Component: a renovação da sessão acontece no proxy.ts.
          }
        },
      },
    },
  )
}
