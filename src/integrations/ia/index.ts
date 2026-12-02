/**
 * Adaptador de IA (Módulo 15). DESLIGADO por padrão no modo gratuito:
 * o Jarvis responde só com comandos fixos, e a extração de PDFs usa regras.
 * Toda funcionalidade que usa IA precisa ter um caminho sem IA.
 */

export type FerramentaIA = {
  nome: string
  descricao: string
  /** JSON Schema gerado a partir do schema Zod da própria tela. */
  parametros: Record<string, unknown>
}

export type MensagemIA = { papel: 'usuario' | 'assistente'; conteudo: string }

export type RespostaIA = {
  texto?: string
  chamadas?: { ferramenta: string; argumentos: unknown }[]
  custo: { tokensEntrada: number; tokensSaida: number; valorUsd: number }
}

export interface ProvedorIA {
  readonly ligado: boolean
  conversar(mensagens: MensagemIA[], ferramentas: FerramentaIA[]): Promise<RespostaIA>
}

/** Implementação padrão do modo gratuito: IA desligada. */
export const iaDesligada: ProvedorIA = {
  ligado: false,
  async conversar() {
    throw new Error('A IA está desligada. Ative em Configurações quando houver fornecedor e teto.')
  },
}
