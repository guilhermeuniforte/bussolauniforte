import { z } from 'zod'

/** Tipos que o usuário pode ligar/desligar no aparelho (os outros chegam nos próximos módulos). */
export const TIPOS_NOTIFICACAO = {
  renovacao: { rotulo: 'Renovações', disponivel: true },
  parcela: { rotulo: 'Parcelas em atraso', disponivel: true },
  tarefa: { rotulo: 'Agenda (tarefas e compromissos)', disponivel: true },
  cotacao: { rotulo: 'Cotações e follow-up', disponivel: true },
  sinistro: { rotulo: 'Sinistros', disponivel: false },
} as const
export type TipoNotificacao = keyof typeof TIPOS_NOTIFICACAO

const hora = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : v),
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use hh:mm.')
    .nullable(),
)

export const preferenciasSchema = z
  .object({
    push_ativo: z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean()),
    tipos_ligados: z.array(z.enum(Object.keys(TIPOS_NOTIFICACAO) as [TipoNotificacao])),
    silencio_ativo: z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean()),
    silencio_inicio: hora,
    silencio_fim: hora,
  })
  .superRefine((d, ctx) => {
    if (!d.silencio_ativo) return
    if (!d.silencio_inicio)
      ctx.addIssue({ code: 'custom', path: ['silencio_inicio'], message: 'Informe o início.' })
    if (!d.silencio_fim)
      ctx.addIssue({ code: 'custom', path: ['silencio_fim'], message: 'Informe o fim.' })
    if (d.silencio_inicio && d.silencio_inicio === d.silencio_fim)
      ctx.addIssue({
        code: 'custom',
        path: ['silencio_fim'],
        message: 'O fim precisa ser diferente do início.',
      })
  })
  .transform((d) => ({
    push_ativo: d.push_ativo,
    tipos_desligados: (Object.keys(TIPOS_NOTIFICACAO) as TipoNotificacao[]).filter(
      (t) => !d.tipos_ligados.includes(t),
    ),
    silencio_inicio: d.silencio_ativo ? d.silencio_inicio : null,
    silencio_fim: d.silencio_ativo ? d.silencio_fim : null,
  }))

export const inscricaoSchema = z.object({
  endpoint: z.url().startsWith('https://').max(2000),
  p256dh: z.string().min(10).max(500),
  auth: z.string().min(8).max(200),
  aparelho: z.string().max(200).default(''),
})

/** Está dentro do horário de silêncio? (aceita faixas que passam da meia-noite, ex.: 20:00–08:00) */
export function emSilencio(agora: string, inicio: string | null, fim: string | null) {
  if (!inicio || !fim) return false
  if (inicio <= fim) return agora >= inicio && agora < fim
  return agora >= inicio || agora < fim
}

/** Nome curto do aparelho a partir do navegador (para a lista "Meus aparelhos"). */
export function nomeAparelho(ua: string) {
  const sistema = /iPhone|iPad/.test(ua)
    ? 'iPhone/iPad'
    : /Android/.test(ua)
      ? 'Android'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'Mac'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Aparelho'
  const navegador = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'navegador'
  return `${sistema} · ${navegador}`
}

/** "há 5 min", "há 2 h", "ontem", "12/11/2026". */
export function quandoFoi(iso: string, agora = new Date()) {
  const seg = Math.max(0, (agora.getTime() - new Date(iso).getTime()) / 1000)
  if (seg < 60) return 'agora'
  if (seg < 3600) return `há ${Math.floor(seg / 60)} min`
  if (seg < 86400) return `há ${Math.floor(seg / 3600)} h`
  if (seg < 172800) return 'ontem'
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso))
}
