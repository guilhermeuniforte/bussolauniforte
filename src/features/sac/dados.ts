import 'server-only'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import type { Produtor } from './protocolo'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

/** Primeira carga desde 01/01/2025; depois, os últimos 45 dias (D191). */
export const INICIO_CARGA = '2025-01-01'
export const DIAS_ATUALIZACAO = 45

export async function listarProdutores(supabase: Cliente): Promise<Produtor[]> {
  const { data } = await supabase.from('sac_produtores').select('codigo, papel, usuario_id, nomes')
  return (data ?? []).map((p) => ({
    codigo: p.codigo,
    papel: p.papel as Produtor['papel'],
    usuario_id: p.usuario_id,
    nomes: p.nomes,
  }))
}

export async function ultimasExecucoes(supabase: Cliente) {
  const { data } = await supabase
    .from('sac_execucoes')
    .select(
      'id, iniciada_em, concluida_em, situacao, periodo_inicio, periodo_fim, resumo, erro, perfis(nome)',
    )
    .order('iniciada_em', { ascending: false })
    .limit(10)
  return data ?? []
}

/** Período da próxima atualização: tudo desde 2025 até ter uma carga completa; depois 45 dias. */
export async function periodoProximaAtualizacao(supabase: Cliente, hoje: string) {
  const { count } = await supabase
    .from('sac_execucoes')
    .select('id', { count: 'exact', head: true })
    .eq('situacao', 'concluida')
    .lte('periodo_inicio', INICIO_CARGA)
  if (!count) return { inicio: INICIO_CARGA, fim: hoje, completa: true }
  const d = new Date(`${hoje}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - DIAS_ATUALIZACAO)
  return { inicio: d.toISOString().slice(0, 10), fim: hoje, completa: false }
}
