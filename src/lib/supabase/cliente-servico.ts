import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { envPublica, envServidor } from '@/lib/env'
import type { Database } from './database.types'

/**
 * Cliente com a CHAVE SECRETA: ignora o RLS.
 * Uso restrito a rotinas do sistema (cron, heartbeat de backup, convites do admin).
 * NUNCA usar em ferramentas do assistente de IA nem em ações disparadas pelo usuário
 * sem checar a permissão antes.
 */
export function criarClienteServico() {
  return createClient<Database>(
    envPublica().NEXT_PUBLIC_SUPABASE_URL,
    envServidor('SUPABASE_SECRET_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
}
