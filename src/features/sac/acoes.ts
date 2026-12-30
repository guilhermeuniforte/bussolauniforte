'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { RELATORIOS, type TipoSac } from './protocolo'

const tipoSchema = z.enum(Object.keys(RELATORIOS) as [TipoSac, ...TipoSac[]])
const data = z.iso.date()

/** Abre o registro de uma atualização vinda do SacWeb. */
export async function iniciarExecucaoSac(periodo: { inicio: string; fim: string }) {
  const perfil = await obterUsuarioAtual()
  const p = z.object({ inicio: data, fim: data }).safeParse(periodo)
  if (!p.success) return { erro: 'Período inválido.' }
  const supabase = await criarClienteServidor()
  const { data: linha, error } = await supabase
    .from('sac_execucoes')
    .insert({ usuario_id: perfil.id, periodo_inicio: p.data.inicio, periodo_fim: p.data.fim })
    .select('id')
    .single()
  if (error || !linha) return { erro: 'Não foi possível registrar a atualização.' }
  return { id: linha.id }
}

/** Grava um pedaço (até 1.000 linhas) de um relatório já convertido. */
export async function gravarLoteSac(tipo: TipoSac, registros: unknown[]) {
  await obterUsuarioAtual()
  const t = tipoSchema.safeParse(tipo)
  const r = z.array(z.record(z.string(), z.unknown())).max(1000).safeParse(registros)
  if (!t.success || !r.success) return { erro: 'Lote inválido.' }
  if (!r.data.length) return { gravados: 0 }
  const supabase = await criarClienteServidor()
  const { data: n, error } = await supabase.rpc('sac_gravar', {
    p_tipo: t.data,
    p_linhas: r.data as never,
  })
  if (error) return { erro: `Falha ao gravar (${error.code ?? 'erro'}).` }
  return { gravados: Number(n ?? 0) }
}

/** Liga clientes e apólices, cria/atualiza apólices e fecha a execução com o resumo. */
export async function concluirExecucaoSac(id: string, resumo: Record<string, unknown>) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Execução inválida.' }
  const supabase = await criarClienteServidor()
  const { data: sinc, error } = await supabase.rpc('sac_sincronizar')
  const final = { ...resumo, sincronizacao: sinc ?? null }
  await supabase
    .from('sac_execucoes')
    .update({
      concluida_em: new Date().toISOString(),
      situacao: error ? 'erro' : 'concluida',
      resumo: final as never,
      erro: error ? `${error.code ?? ''} ${error.message}`.slice(0, 2000) : null,
    })
    .eq('id', id)
  revalidatePath('/configuracoes/sac')
  revalidatePath('/comissoes')
  revalidatePath('/apolices')
  if (error)
    return { erro: 'A sincronização das apólices falhou. Os dados do SAC ficaram gravados.' }
  return { sincronizacao: sinc }
}

/** Marca a execução com erro (ex.: a sessão do SAC caiu). */
export async function falharExecucaoSac(id: string, motivo: string) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return
  const supabase = await criarClienteServidor()
  await supabase
    .from('sac_execucoes')
    .update({
      concluida_em: new Date().toISOString(),
      situacao: 'erro',
      erro: String(motivo).slice(0, 2000),
    })
    .eq('id', id)
}
