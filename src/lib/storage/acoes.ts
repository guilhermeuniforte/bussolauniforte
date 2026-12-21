'use server'

import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { ESPACO_ESGOTADO, LIMITE_ARQUIVO, PREFIXO_R2 } from './index'
import { configR2, urlEnvioR2 } from './r2'

const CAMINHO = /^clientes\/([0-9a-f-]{36})\/[0-9a-f-]{36}\/v\d+\.[a-z0-9]+$/

/**
 * Antes do navegador enviar um documento: com o R2 configurado, confere se o usuário enxerga o
 * cliente do caminho e devolve um link temporário de envio. Sem o R2, o navegador envia ao
 * Supabase Storage como antes (as políticas do bucket conferem).
 */
export async function prepararEnvio(
  caminhoBase: string,
  tamanho: number,
): Promise<{ caminho: string; url?: string } | { erro: string }> {
  await obterUsuarioAtual()
  const m = CAMINHO.exec(caminhoBase)
  if (!m || !(tamanho > 0) || tamanho > LIMITE_ARQUIVO) return { erro: 'Arquivo inválido.' }
  if (!configR2()) return { caminho: caminhoBase }
  const supabase = await criarClienteServidor()
  const { data: cliente } = await supabase
    .from('clientes')
    .select('id')
    .eq('id', m[1])
    .maybeSingle()
  if (!cliente) return { erro: 'Sem permissão para este cliente.' }
  const { data: cabe } = await supabase.rpc('r2_pode_enviar', { p_tamanho: tamanho })
  if (cabe === false) return { erro: ESPACO_ESGOTADO }
  const caminho = PREFIXO_R2 + caminhoBase
  const url = await urlEnvioR2(caminho)
  return url ? { caminho, url } : { erro: 'Armazenamento indisponível.' }
}

/** Espaço ocupado: Supabase (1 GB grátis) e R2 (10 GB grátis). */
export async function espacoArmazenamento() {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data } = await supabase.rpc('espaco_armazenamento').maybeSingle()
  return {
    supabase: Number(data?.supabase ?? 0),
    r2: Number(data?.r2 ?? 0),
    usaR2: !!configR2(),
  }
}
