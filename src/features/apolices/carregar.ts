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
    ...(await valoresDaCotacaoEscolhida(supabase, { renovacaoDaApolice: anteriorId })),
  }
}

type CotacaoEscolhida = {
  seguradora_id: string
  produto_id: string | null
  premio_liquido: number | null
  premio_total: number | null
  forma_pagamento: string | null
  qtd_parcelas: number | null
  percentual_comissao: number | null
}

/** Campos da apólice que vêm da cotação escolhida (Módulo 9). */
export function camposDaCotacao(c: CotacaoEscolhida): ValoresIniciaisApolice {
  const v: ValoresIniciaisApolice = { seguradora_id: c.seguradora_id, produto_id: c.produto_id }
  if (c.premio_liquido) v.premio_liquido = c.premio_liquido
  if (c.premio_liquido && c.premio_total && c.premio_total > c.premio_liquido)
    v.iof = Math.round((c.premio_total - c.premio_liquido) * 100) / 100
  if (c.forma_pagamento) v.forma_pagamento = c.forma_pagamento
  if (c.qtd_parcelas) v.qtd_parcelas = c.qtd_parcelas
  if (c.percentual_comissao !== null) v.percentual_comissao = c.percentual_comissao
  return v
}

const CAMPOS_COTACAO =
  'seguradora_id, produto_id, premio_liquido, premio_total, forma_pagamento, qtd_parcelas, percentual_comissao'

async function valoresDaCotacaoEscolhida(
  supabase: Cliente,
  alvo: { renovacaoDaApolice: string },
): Promise<ValoresIniciaisApolice> {
  const { data: ren } = await supabase
    .from('renovacoes')
    .select('id')
    .eq('apolice_id', alvo.renovacaoDaApolice)
    .maybeSingle()
  if (!ren) return {}
  const { data: c } = await supabase
    .from('cotacoes')
    .select(CAMPOS_COTACAO)
    .eq('renovacao_id', ren.id)
    .eq('status', 'escolhida')
    .maybeSingle()
  return c ? camposDaCotacao(c) : {}
}

/** Oportunidade ganha: cliente, ramo e corretor da oportunidade + a cotação escolhida. */
export async function valoresDaOportunidade(
  supabase: Cliente,
  id: string,
): Promise<ValoresIniciaisApolice | null> {
  const { data: o } = await supabase
    .from('oportunidades')
    .select('id, cliente_id, ramo_id, corretor_id, apolice_id, clientes(nome)')
    .eq('id', id)
    .maybeSingle()
  if (!o) return null
  const { data: c } = await supabase
    .from('cotacoes')
    .select(CAMPOS_COTACAO)
    .eq('oportunidade_id', id)
    .eq('status', 'escolhida')
    .maybeSingle()
  return {
    cliente_id: o.cliente_id,
    cliente_nome: o.clientes?.nome ?? '',
    ...(o.ramo_id ? { ramo_id: o.ramo_id } : {}),
    corretores: [{ corretor_id: o.corretor_id, percentual: 100 }],
    oportunidade_id: o.id,
    ...(c ? camposDaCotacao(c) : {}),
  }
}
