import { z } from 'zod'

export const conviteSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(120, 'Nome muito longo.'),
  email: z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.')),
})

export const idUsuarioSchema = z.uuid('Usuário inválido.')

/** Resultado das ações de admin que geram link (convite e redefinição). */
export type EstadoLink = {
  erro?: string
  campos?: Record<string, string>
  link?: string
  para?: string
}
