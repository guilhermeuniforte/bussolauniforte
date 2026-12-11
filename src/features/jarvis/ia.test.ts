import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

vi.mock('server-only', () => ({}))
vi.mock('@/features/auth/sessao', () => ({
  obterUsuarioAtual: async () => ({ id: 'u1', nome: 'Guilherme', papel: 'admin' }),
}))
const rpc = vi.fn()
const supabaseFalso = {
  from: () => {
    const q = {
      select: () => q,
      maybeSingle: async () => ({
        data: { ligada: true, modelo: 'claude-sonnet-5-5', cotacao_dolar: 6 },
      }),
    }
    return q
  },
  rpc: (nome: string, args?: unknown) => {
    rpc(nome, args)
    if (nome === 'ia_gasto_mes') return Promise.resolve({ data: gastoAtual })
    return Promise.resolve({ data: null, error: null })
  },
}
let gastoAtual = 0
vi.mock('@/lib/supabase/cliente-servidor', () => ({
  criarClienteServidor: async () => supabaseFalso,
}))

import { custoUsd } from '@/integrations/ia/anthropic'
import { configIA, lerValorReais } from '@/integrations/ia/config'
import { historicoDasTrocas } from './historico'
import { criarFerramentas } from './ia-ferramentas'
import { paraTexto, perguntarIA } from './ia'

const env = { ...process.env }
beforeEach(() => {
  process.env.IA_FORNECEDOR = 'anthropic'
  process.env.IA_API_KEY = 'sk-ant-teste-0123456789abcdefghij'
  process.env.IA_TETO_MENSAL_BRL = '100'
  gastoAtual = 0
  rpc.mockClear()
})
afterEach(() => {
  process.env = { ...env }
  vi.unstubAllGlobals()
})

function respostaApi(content: unknown[], stop: string, entrada = 1000, saida = 100) {
  return new Response(
    JSON.stringify({
      content,
      stop_reason: stop,
      usage: { input_tokens: entrada, output_tokens: saida },
    }),
    { status: 200 },
  )
}

describe('Jarvis com IA (Módulo 15.1)', () => {
  it('custo pelo preço de cada modelo', () => {
    expect(custoUsd('claude-sonnet-5-5', 1_000_000, 100_000)).toBeCloseTo(3)
    expect(custoUsd('claude-haiku-5-5', 1_000_000, 1_000_000)).toBeCloseTo(0.6)
  })

  it('só liga com fornecedor, chave e teto', () => {
    expect(configIA().disponivel).toBe(true)
    process.env.IA_TETO_MENSAL_BRL = '0'
    expect(configIA().disponivel).toBe(false)
    process.env.IA_TETO_MENSAL_BRL = '100'
    process.env.IA_FORNECEDOR = 'desligada'
    expect(configIA().disponivel).toBe(false)
    process.env.IA_FORNECEDOR = 'anthropic'
    process.env.IA_API_KEY = ''
    expect(configIA().disponivel).toBe(false)
    expect(configIA().diagnostico).toEqual({ fornecedor: true, chave: false, teto: true })
  })

  it('aceita fornecedor com maiúscula e teto com vírgula ou R$', () => {
    process.env.IA_FORNECEDOR = 'Anthropic'
    process.env.IA_TETO_MENSAL_BRL = '300,00'
    expect(configIA()).toMatchObject({ disponivel: true, tetoBrl: 300 })
    expect(lerValorReais('R$ 1.500,50')).toBe(1500.5)
    expect(lerValorReais('abc')).toBe(0)
  })

  it('as ferramentas viram JSON Schema e abrir_tela só aceita telas do sistema', () => {
    const fs = criarFerramentas(async () => null)
    for (const f of fs) expect(z.toJSONSchema(f.entrada)).toHaveProperty('type', 'object')
    const abrir = fs.find((f) => f.nome === 'abrir_tela')!
    expect(abrir.entrada.safeParse({ href: '/renovacoes' }).success).toBe(true)
    expect(abrir.entrada.safeParse({ href: 'https://site.com' }).success).toBe(false)
  })

  it('resultado grande é cortado', () => {
    expect(paraTexto({ a: 'x'.repeat(20_000) }).length).toBeLessThan(12_100)
  })

  it('histórico leva as últimas trocas com o resumo da resposta', () => {
    const h = historicoDasTrocas([
      {
        frase: 'renovações do mês',
        resposta: {
          tipo: 'lista',
          entendi: 'Renovações',
          itens: [{ titulo: 'TNS LOG' }],
          vazio: '',
        },
      },
      { frase: 'xyz', resposta: { tipo: 'nao_entendi', entendi: 'Não entendi', sugestoes: [] } },
    ])
    expect(h).toEqual([
      { papel: 'usuario', conteudo: 'renovações do mês' },
      { papel: 'assistente', conteudo: 'Renovações\n• TNS LOG' },
    ])
  })

  it('consulta pela ferramenta, devolve a proposta e registra o custo', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        respostaApi(
          [
            {
              type: 'tool_use',
              id: 't1',
              name: 'propor_tarefa',
              input: { titulo: 'Ligar para a TNS', prazo: '2026-12-14' },
            },
          ],
          'tool_use',
        ),
      )
      .mockResolvedValueOnce(
        respostaApi([{ type: 'text', text: 'Preparei a tarefa.' }], 'end_turn'),
      )
    vi.stubGlobal('fetch', fetch)
    const r = await perguntarIA(
      'cria uma tarefa para ligar para a TNS segunda',
      [],
      async () => null,
    )
    expect(r).toEqual({
      ok: true,
      texto: 'Preparei a tarefa.',
      proposta: { tipo: 'tarefa', titulo: 'Ligar para a TNS', prazo: '2026-12-14', hora: null },
    })
    const corpo = JSON.parse(fetch.mock.calls[1]![1].body)
    expect(corpo.messages.at(-1).content[0]).toMatchObject({
      type: 'tool_result',
      tool_use_id: 't1',
    })
    expect(fetch.mock.calls[0]![1].headers['x-api-key']).toBe('sk-ant-teste-0123456789abcdefghij')
    expect(rpc).toHaveBeenCalledWith('ia_registrar_uso', {
      p_modelo: 'claude-sonnet-5-5',
      p_entrada: 2000,
      p_saida: 200,
      p_custo_usd: custoUsd('claude-sonnet-5-5', 2000, 200),
    })
  })

  it('no teto, não chama a IA', async () => {
    gastoAtual = 100
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const r = await perguntarIA('quanto vence?', [], async () => null)
    expect(r).toMatchObject({ ok: false, motivo: 'teto' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('chave recusada vira aviso, sem quebrar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'invalid x-api-key' } }), {
          status: 401,
        }),
      ),
    )
    const r = await perguntarIA('oi', [], async () => null)
    expect(r).toMatchObject({ ok: false, motivo: 'erro' })
    if (!r.ok) expect(r.mensagem).toContain('IA_API_KEY')
  })
})
