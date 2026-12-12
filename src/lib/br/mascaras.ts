// Máscaras de digitação no padrão brasileiro. Recebem o texto digitado e devolvem formatado.
import { soAlfanumerico, soDigitos } from './validacoes'

/** Aplica um molde: 9 = dígito, A = letra, X = letra ou dígito; o resto é literal. */
export function aplicarMolde(valor: string, molde: string): string {
  const entrada = soAlfanumerico(valor)
  let saida = ''
  let i = 0
  for (const m of molde) {
    if (i >= entrada.length) break
    const c = entrada[i]
    if (m === '9') {
      if (!/\d/.test(c)) break
      saida += c
      i++
    } else if (m === 'A') {
      if (!/[A-Z]/.test(c)) break
      saida += c
      i++
    } else if (m === 'X') {
      saida += c
      i++
    } else {
      saida += m
    }
  }
  return saida
}

export const mascaraCpf = (v: string) => aplicarMolde(soDigitos(v), '999.999.999-99')

/** CNPJ numérico ou alfanumérico: XX.XXX.XXX/XXXX-99. */
export const mascaraCnpj = (v: string) => aplicarMolde(v, 'XX.XXX.XXX/XXXX-99')

/** Decide CPF ou CNPJ pelo tamanho (até 11 caracteres numéricos = CPF). */
export function mascaraCpfCnpj(v: string): string {
  const limpo = soAlfanumerico(v)
  return limpo.length <= 11 && /^\d*$/.test(limpo) ? mascaraCpf(limpo) : mascaraCnpj(limpo)
}

export function mascaraTelefone(v: string): string {
  const d = soDigitos(v).slice(0, 11)
  return d.length <= 10 ? aplicarMolde(d, '(99) 9999-9999') : aplicarMolde(d, '(99) 99999-9999')
}

/** Telefone de atendimento: 0800-770-9400, 4004-1234 ou o telefone comum com DDD. */
export function mascaraTelefoneUtil(v: string): string {
  const d = soDigitos(v)
  if (/^0[3589]/.test(d)) return aplicarMolde(d.slice(0, 11), '9999-999-9999')
  if (/^[34]00/.test(d) && d.length <= 8) return aplicarMolde(d, '9999-9999')
  return mascaraTelefone(d)
}

export const mascaraCep = (v: string) => aplicarMolde(soDigitos(v), '99999-999')

/** Placa antiga (ABC-1234) ou Mercosul (ABC1D23), decidida pelo 5º caractere. */
export function mascaraPlaca(v: string): string {
  const p = soAlfanumerico(v).slice(0, 7)
  if (p.length >= 5 && /[A-Z]/.test(p[4])) return aplicarMolde(p, 'AAA9A99')
  return aplicarMolde(p, 'AAA-9999')
}

export const mascaraData = (v: string) => aplicarMolde(soDigitos(v), '99/99/9999')

const formatoMoeda = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Digitação de valor em centavos: "123456" → "R$ 1.234,56". */
export function mascaraMoeda(v: string): string {
  const d = soDigitos(v)
    .replace(/^0+(?=\d)/, '')
    .slice(0, 13)
  if (!d) return ''
  return `R$ ${formatoMoeda.format(Number(d) / 100)}`
}

export type TipoMascara =
  'cpf' | 'cnpj' | 'cpf-cnpj' | 'telefone' | 'telefone-util' | 'cep' | 'placa' | 'data' | 'moeda'

export const MASCARAS: Record<TipoMascara, (v: string) => string> = {
  cpf: mascaraCpf,
  cnpj: mascaraCnpj,
  'cpf-cnpj': mascaraCpfCnpj,
  telefone: mascaraTelefone,
  'telefone-util': mascaraTelefoneUtil,
  cep: mascaraCep,
  placa: mascaraPlaca,
  data: mascaraData,
  moeda: mascaraMoeda,
}
