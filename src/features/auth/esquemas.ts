import { z } from 'zod'

export const entrarSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.')),
  senha: z.string().min(1, 'Informe a senha.'),
  proxima: z.string().optional(),
})

export const SENHA_MINIMA = 10

export const definirSenhaSchema = z
  .object({
    senha: z
      .string()
      .min(SENHA_MINIMA, `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`)
      .regex(/[A-Za-z]/, 'A senha precisa ter pelo menos uma letra.')
      .regex(/[0-9]/, 'A senha precisa ter pelo menos um número.'),
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, {
    message: 'As senhas não são iguais.',
    path: ['confirmacao'],
  })

/** Estado devolvido pelas Server Actions dos formulários. */
export type EstadoFormulario = {
  erro?: string
  campos?: Record<string, string>
}

/** Primeiro erro de cada campo, no formato que os formulários mostram. */
export function errosPorCampo(erro: z.ZodError): Record<string, string> {
  const campos: Record<string, string> = {}
  for (const issue of erro.issues) {
    const campo = String(issue.path[0] ?? 'geral')
    campos[campo] ??= issue.message
  }
  return campos
}

/** Mensagens amigáveis para os erros do Supabase Auth no login. */
export function mensagemErroLogin(codigo: string | undefined): string {
  switch (codigo) {
    case 'user_banned':
      return 'Este usuário está desativado. Fale com o administrador.'
    case 'email_not_confirmed':
      return 'Este acesso ainda não foi ativado. Use o link de convite que você recebeu.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
    default:
      return 'E-mail ou senha incorretos.'
  }
}
