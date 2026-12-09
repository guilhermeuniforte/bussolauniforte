import { z } from 'zod'

// Variáveis públicas (vão para o navegador). Nunca coloque segredos com o prefixo NEXT_PUBLIC_.
const publicas = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_AMBIENTE: z.enum(['local', 'homologacao', 'producao']).default('local'),
})

// Variáveis só do servidor.
const servidor = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  BACKUP_HEARTBEAT_TOKEN: z.string().min(32),
  // Integração com o Outlook (Módulo 13): aplicativo registrado no Microsoft Entra ID pela TI.
  MICROSOFT_CLIENT_ID: z.string().min(1),
  MICROSOFT_TENANT_ID: z.string().min(1),
  MICROSOFT_CLIENT_SECRET: z.string().min(1),
  // E-mails automáticos (Módulo 27): Gmail da corretora com senha de app.
  GMAIL_USUARIO: z.email(),
  GMAIL_SENHA_APP: z.string().min(8),
})

/** Lê e valida as variáveis públicas. Chame dentro de funções, não no topo do módulo. */
export function envPublica() {
  return publicas.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_AMBIENTE: process.env.NEXT_PUBLIC_AMBIENTE,
  })
}

/** Lê uma variável só do servidor, com validação. */
export function envServidor<K extends keyof z.infer<typeof servidor>>(chave: K) {
  return servidor.shape[chave].parse(process.env[chave]) as z.infer<typeof servidor>[K]
}
