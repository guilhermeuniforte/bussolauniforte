/** Inadimplentes (Módulo 33): faixas de atraso e totais da lista. */

export type Inadimplente = {
  cliente_id: string
  cliente_nome: string
  documento: string | null
  telefone: string | null
  whatsapp: string | null
  email: string | null
  corretor_nome: string | null
  parcelas: number
  valor: number
  desde: string
  dias_atraso: number
  apolices: string[]
  ultimo_pagamento: string | null
}

export const FAIXAS_ATRASO = [
  'Até 15 dias',
  '16 a 30 dias',
  '31 a 60 dias',
  'Mais de 60 dias',
] as const

export function faixaAtraso(dias: number): (typeof FAIXAS_ATRASO)[number] {
  if (dias <= 15) return 'Até 15 dias'
  if (dias <= 30) return '16 a 30 dias'
  if (dias <= 60) return '31 a 60 dias'
  return 'Mais de 60 dias'
}

export function totaisInadimplentes(lista: Inadimplente[]) {
  const valor = Math.round(lista.reduce((s, l) => s + Number(l.valor), 0) * 100) / 100
  return {
    clientes: lista.length,
    parcelas: lista.reduce((s, l) => s + l.parcelas, 0),
    valor,
    maiorAtraso: lista.reduce((m, l) => Math.max(m, l.dias_atraso), 0),
    maisDe30: lista.filter((l) => l.dias_atraso > 30).length,
  }
}

/** Link de WhatsApp do cliente (celular com DDD), ou null. */
export function linkWhatsapp(numero: string | null): string | null {
  const d = (numero ?? '').replace(/\D/g, '')
  if (d.length < 10 || d.length > 11) return null
  return `https://wa.me/55${d}`
}
