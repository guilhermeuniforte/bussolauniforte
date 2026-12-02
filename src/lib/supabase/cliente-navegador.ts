import { createBrowserClient } from '@supabase/ssr'
import { envPublica } from '@/lib/env'

/** Cliente Supabase para componentes do navegador. Usa a sessão do usuário: o RLS sempre vale. */
export function criarClienteNavegador() {
  const env = envPublica()
  return createBrowserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
}
