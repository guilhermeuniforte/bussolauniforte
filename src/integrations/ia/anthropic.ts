import 'server-only'

// Conector da Anthropic (Módulo 15.1). Só roda no servidor: a chave nunca vai ao navegador.

export const MODELOS_IA = {
  'claude-sonnet-5-5': { rotulo: 'Claude Sonnet 5.5', entradaUsd: 2, saidaUsd: 10 },
  'claude-haiku-5-5': { rotulo: 'Claude Haiku 5.5', entradaUsd: 0.1, saidaUsd: 0.5 },
} as const
export type ModeloIA = keyof typeof MODELOS_IA

export type BlocoTexto = { type: 'text'; text: string }
export type BlocoFerramenta = { type: 'tool_use'; id: string; name: string; input: unknown }
export type BlocoResultado = {
  type: 'tool_result'
  tool_use_id: string
  content: string
  is_error?: boolean
}
export type MensagemAnthropic = {
  role: 'user' | 'assistant'
  content: string | (BlocoTexto | BlocoFerramenta | BlocoResultado)[]
}
export type FerramentaAnthropic = {
  name: string
  description: string
  input_schema: Record<string, unknown>
}
export type RespostaAnthropic = {
  content: (BlocoTexto | BlocoFerramenta)[]
  stop_reason: string
  usage: { input_tokens: number; output_tokens: number }
}

export class ErroIA extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message)
  }
}

/** Custo em dólar de uma chamada, pela tabela de preços (por milhão de tokens). */
export function custoUsd(modelo: ModeloIA, entrada: number, saida: number): number {
  const p = MODELOS_IA[modelo]
  return (entrada * p.entradaUsd + saida * p.saidaUsd) / 1_000_000
}

/** Uma chamada à API de mensagens. */
export async function chamarAnthropic(p: {
  chave: string
  modelo: ModeloIA
  sistema: string
  mensagens: MensagemAnthropic[]
  ferramentas: FerramentaAnthropic[]
  maxTokens?: number
}): Promise<RespostaAnthropic> {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': p.chave,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: p.modelo,
      max_tokens: p.maxTokens ?? 1500,
      system: p.sistema,
      messages: p.mensagens,
      tools: p.ferramentas,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(45_000),
  })
  const json = (await r.json().catch(() => null)) as
    (RespostaAnthropic & { error?: { message?: string } }) | null
  if (!r.ok || !json) {
    throw new ErroIA(json?.error?.message ?? `Erro ${r.status} na IA.`, r.status)
  }
  return json
}
