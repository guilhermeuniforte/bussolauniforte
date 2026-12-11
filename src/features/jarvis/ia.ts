import 'server-only'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import {
  chamarAnthropic,
  custoUsd,
  ErroIA,
  MODELOS_IA,
  type BlocoResultado,
  type FerramentaAnthropic,
  type MensagemAnthropic,
  type ModeloIA,
} from '@/integrations/ia/anthropic'
import { configIA } from '@/integrations/ia/config'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { hojeSP } from './interpretar'
import { criarFerramentas, LIMITE_RESULTADO, sistemaJarvis, type Proposta } from './ia-ferramentas'

// Jarvis com IA (Módulo 15.1). Roda com a sessão de quem perguntou: o RLS vale para tudo o que
// as ferramentas leem. Nada é gravado aqui; criar tarefa/compromisso vira proposta para confirmar.

export const historicoSchema = z
  .array(
    z.object({
      papel: z.enum(['usuario', 'assistente']),
      conteudo: z.string().trim().min(1).max(4000),
    }),
  )
  .max(12)

export type HistoricoJarvis = z.infer<typeof historicoSchema>

export type ResultadoIA =
  | { ok: true; texto: string; proposta: Proposta | null }
  | { ok: false; motivo: 'desligada' | 'teto' | 'erro'; mensagem: string }

type Supabase = Awaited<ReturnType<typeof criarClienteServidor>>
type Executor = (supabase: Supabase, entrada: Record<string, unknown>) => Promise<unknown>

/** A IA pode responder agora? (chave cadastrada, ligada nas Configurações e abaixo do teto) */
export async function situacaoIA(supabase: Supabase) {
  const env = configIA()
  const { data: cfg } = await supabase
    .from('ia_config')
    .select('ligada, modelo, cotacao_dolar')
    .maybeSingle()
  const { data: gasto } = await supabase.rpc('ia_gasto_mes')
  const gastoBrl = Number(gasto ?? 0)
  return {
    chaveCadastrada: env.disponivel,
    ligada: !!cfg?.ligada,
    modelo: ((cfg?.modelo ?? 'claude-sonnet-5-5') in MODELOS_IA
      ? cfg?.modelo
      : 'claude-sonnet-5-5') as ModeloIA,
    cotacao: Number(cfg?.cotacao_dolar ?? 6),
    tetoBrl: env.tetoBrl,
    gastoBrl,
    pode: env.disponivel && !!cfg?.ligada && gastoBrl < env.tetoBrl,
    diagnostico: env.diagnostico,
  }
}

/** Resultado da ferramenta em texto, cortado (para não gastar tokens à toa). */
export function paraTexto(valor: unknown): string {
  const t = JSON.stringify(valor ?? null)
  return t.length > LIMITE_RESULTADO ? `${t.slice(0, LIMITE_RESULTADO)}…(cortado)` : t
}

export async function perguntarIA(
  frase: string,
  historico: HistoricoJarvis,
  comando: (frase: string) => Promise<unknown>,
): Promise<ResultadoIA> {
  const FERRAMENTAS = criarFerramentas(comando)
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const s = await situacaoIA(supabase)
  if (!s.chaveCadastrada || !s.ligada)
    return { ok: false, motivo: 'desligada', mensagem: 'A IA do Jarvis está desligada.' }
  if (!s.pode)
    return {
      ok: false,
      motivo: 'teto',
      mensagem:
        'O teto mensal da IA foi atingido. O Jarvis volta a usar só os comandos até o mês que vem.',
    }
  const chave = configIA().chave!

  const mensagens: MensagemAnthropic[] = [
    ...historico.map((h) => ({
      role: h.papel === 'usuario' ? ('user' as const) : ('assistant' as const),
      content: h.conteudo,
    })),
    { role: 'user', content: frase.slice(0, 2000) },
  ]
  // A API exige começar pelo usuário e alternar papéis.
  while (mensagens.length && mensagens[0]!.role !== 'user') mensagens.shift()

  const ferramentas: FerramentaAnthropic[] = FERRAMENTAS.map((f) => ({
    name: f.nome,
    description: f.descricao,
    input_schema: z.toJSONSchema(f.entrada) as Record<string, unknown>,
  }))
  const sistema = sistemaJarvis({ nome: perfil.nome, hoje: hojeSP(), papel: perfil.papel })

  let entrada = 0
  let saida = 0
  let proposta: Proposta | null = null
  let texto = ''
  try {
    for (let rodada = 0; rodada < 6; rodada++) {
      const r = await chamarAnthropic({ chave, modelo: s.modelo, sistema, mensagens, ferramentas })
      entrada += r.usage.input_tokens
      saida += r.usage.output_tokens
      const textos = r.content.filter((b) => b.type === 'text').map((b) => b.text)
      const chamadas = r.content.filter((b) => b.type === 'tool_use')
      if (r.stop_reason !== 'tool_use' || chamadas.length === 0) {
        texto = textos.join('\n').trim()
        break
      }
      mensagens.push({ role: 'assistant', content: r.content })
      const resultados: BlocoResultado[] = []
      for (const c of chamadas) {
        const f = FERRAMENTAS.find((x) => x.nome === c.name)
        if (!f) {
          resultados.push({
            type: 'tool_result',
            tool_use_id: c.id,
            content: 'Ferramenta desconhecida.',
            is_error: true,
          })
          continue
        }
        const dados = f.entrada.safeParse(c.input)
        if (!dados.success) {
          resultados.push({
            type: 'tool_result',
            tool_use_id: c.id,
            content: `Parâmetros inválidos: ${dados.error.issues.map((i) => i.message).join('; ')}`,
            is_error: true,
          })
          continue
        }
        try {
          const valor = await (f.executar as Executor)(
            supabase,
            dados.data as Record<string, unknown>,
          )
          if (f.proposta) proposta = valor as Proposta
          resultados.push({ type: 'tool_result', tool_use_id: c.id, content: paraTexto(valor) })
        } catch (e) {
          resultados.push({
            type: 'tool_result',
            tool_use_id: c.id,
            content: e instanceof Error ? e.message.slice(0, 300) : 'Erro ao consultar.',
            is_error: true,
          })
        }
      }
      mensagens.push({ role: 'user', content: resultados })
      if (rodada === 5) texto = textos.join('\n').trim()
    }
  } catch (e) {
    await registrar(supabase, s.modelo, entrada, saida)
    const mensagem =
      e instanceof ErroIA && (e.status === 401 || e.status === 403)
        ? 'A chave da IA foi recusada. Confira a variável IA_API_KEY na Vercel.'
        : 'A IA não respondeu agora. Tente de novo ou use um comando.'
    return { ok: false, motivo: 'erro', mensagem }
  }
  await registrar(supabase, s.modelo, entrada, saida)
  return {
    ok: true,
    texto: texto || (proposta ? 'Confira e confirme abaixo.' : 'Não encontrei uma resposta.'),
    proposta,
  }
}

async function registrar(supabase: Supabase, modelo: ModeloIA, entrada: number, saida: number) {
  if (entrada + saida === 0) return
  await supabase.rpc('ia_registrar_uso', {
    p_modelo: modelo,
    p_entrada: entrada,
    p_saida: saida,
    p_custo_usd: custoUsd(modelo, entrada, saida),
  })
}
