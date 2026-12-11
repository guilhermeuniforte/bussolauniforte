import 'server-only'
import { z } from 'zod'

const esquema = z.object({
  IA_FORNECEDOR: z.enum(['desligada', 'anthropic']).catch('desligada'),
  IA_API_KEY: z.string().trim().optional().catch(undefined),
  IA_TETO_MENSAL_BRL: z.coerce.number().min(0).catch(0),
})

/** Variáveis da IA (cadastradas na Vercel). Sem chave ou sem teto, a IA fica desligada. */
export function configIA() {
  const c = esquema.parse({
    IA_FORNECEDOR: process.env.IA_FORNECEDOR ?? 'desligada',
    IA_API_KEY: process.env.IA_API_KEY,
    IA_TETO_MENSAL_BRL: process.env.IA_TETO_MENSAL_BRL ?? 0,
  })
  const chave = c.IA_API_KEY && c.IA_API_KEY.length > 20 ? c.IA_API_KEY : null
  return {
    disponivel: c.IA_FORNECEDOR === 'anthropic' && !!chave && c.IA_TETO_MENSAL_BRL > 0,
    chave,
    tetoBrl: c.IA_TETO_MENSAL_BRL,
    fornecedor: c.IA_FORNECEDOR,
  }
}
