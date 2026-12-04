import 'server-only'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { fimSugerido } from './esquemas'
import type { ValoresIniciaisApolice } from './componentes/formulario-apolice'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

export async function idUniforte(supabase: Cliente) {
  const { data } = await supabase
    .from('parceiros')
    .select('id')
    .ilike('nome', 'uniforte%')
    .limit(1)
    .maybeSingle()
  return data?.id ?? null
}

/** Valores para editar uma apólice existente. */
export async function valoresDaApolice(
  supabase: Cliente,
  id: string,
): Promise<ValoresIniciaisApolice | null> {
  const { data: a } = await supabase
    .from('apolices')
    .select('*, clientes(nome), apolice_corretores(corretor_id, percentual)')
    .eq('id', id)
    .maybeSingle()
  if (!a) return null
  const { clientes, apolice_corretores, ...resto } = a
  return { ...resto, cliente_nome: clientes?.nome ?? '', corretores: apolice_corretores }
}

/** Renovação: copia a apólice anterior, com vigência de um ano a partir do fim dela e valores em branco. */
export async function valoresDaRenovacao(
  supabase: Cliente,
  anteriorId: string,
): Promise<ValoresIniciaisApolice | null> {
  const v = await valoresDaApolice(supabase, anteriorId)
  if (!v || !v.fim_vigencia) return null
  return {
    cliente_id: v.cliente_id,
    cliente_nome: v.cliente_nome,
    seguradora_id: v.seguradora_id,
    ramo_id: v.ramo_id,
    produto_id: v.produto_id,
    parceiro_id: v.parceiro_id,
    tipo: v.tipo,
    inicio_vigencia: v.fim_vigencia,
    fim_vigencia: fimSugerido(v.fim_vigencia),
    forma_pagamento: v.forma_pagamento,
    comissao_recebimento: v.comissao_recebimento,
    comissao_pagamento: v.comissao_pagamento,
    qtd_parcelas: v.qtd_parcelas,
    percentual_iof: v.percentual_iof,
    percentual_comissao: v.percentual_comissao,
    percentual_parceiro: v.percentual_parceiro,
    corretores: v.corretores,
    apolice_anterior_id: anteriorId,
  }
}
