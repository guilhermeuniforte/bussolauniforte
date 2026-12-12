// Validações de documentos e formatos brasileiros. Funções puras, usadas na tela, na API e na IA.

/** Remove tudo que não for dígito. */
export const soDigitos = (v: string) => v.replace(/\D/g, '')

/** Remove pontuação e deixa letras maiúsculas (para CNPJ alfanumérico e placa). */
export const soAlfanumerico = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '')

function todosIguais(v: string) {
  return /^(.)\1+$/.test(v)
}

/** CPF com dígitos verificadores. Aceita com ou sem pontuação. */
export function cpfValido(valor: string): boolean {
  const cpf = soDigitos(valor)
  if (cpf.length !== 11 || todosIguais(cpf)) return false
  const dv = (base: string, pesoInicial: number) => {
    const soma = [...base].reduce((s, d, i) => s + Number(d) * (pesoInicial - i), 0)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return dv(cpf.slice(0, 9), 10) === Number(cpf[9]) && dv(cpf.slice(0, 10), 11) === Number(cpf[10])
}

/**
 * CNPJ com dígitos verificadores, inclusive o CNPJ alfanumérico (Receita Federal, a partir de
 * julho de 2026): as 12 primeiras posições podem ter letras; os 2 dígitos verificadores são números.
 * Cada caractere vale (código ASCII − 48), então "0"–"9" valem 0–9 e "A" vale 17.
 */
export function cnpjValido(valor: string): boolean {
  const cnpj = soAlfanumerico(valor)
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj) || todosIguais(cnpj)) return false
  const valorDe = (c: string) => c.charCodeAt(0) - 48
  const dv = (base: string) => {
    const pesos =
      base.length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const soma = [...base].reduce((s, c, i) => s + valorDe(c) * pesos[i], 0)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const d1 = dv(cnpj.slice(0, 12))
  const d2 = dv(cnpj.slice(0, 12) + d1)
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13])
}

/** CPF (11 dígitos) ou CNPJ (14 caracteres). */
export function documentoValido(valor: string): boolean {
  const limpo = soAlfanumerico(valor)
  return limpo.length === 11 ? cpfValido(limpo) : cnpjValido(limpo)
}

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23). */
export function placaValida(valor: string): boolean {
  return /^[A-Z]{3}[0-9][0-9A-Z][0-9]{2}$/.test(soAlfanumerico(valor))
}

/** CEP com 8 dígitos. */
export function cepValido(valor: string): boolean {
  return /^\d{8}$/.test(soDigitos(valor)) && !todosIguais(soDigitos(valor))
}

/** Telefone com DDD: fixo (10 dígitos) ou celular começando com 9 (11 dígitos). */
export function telefoneValido(valor: string): boolean {
  const t = soDigitos(valor)
  if (!/^[1-9]{2}/.test(t)) return false
  return (t.length === 10 && /^[2-5]/.test(t[2])) || (t.length === 11 && t[2] === '9')
}

/**
 * Telefone de atendimento: o comum (com DDD), os gratuitos e especiais de 11 dígitos
 * (0800, 0300, 0500, 0900) e os de capitais e regiões metropolitanas de 8 dígitos (3003, 4004...).
 */
export function telefoneUtilValido(valor: string): boolean {
  const t = soDigitos(valor)
  if (/^0[3589]00\d{7}$/.test(t)) return true
  if (/^[34]00\d{5}$/.test(t)) return true
  return telefoneValido(t)
}

/** Data dd/mm/aaaa que existe no calendário. Devolve a data em ISO (aaaa-mm-dd) ou null. */
export function dataBrParaIso(valor: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim())
  if (!m) return null
  const [, dia, mes, ano] = m
  const d = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)))
  const ok =
    d.getUTCFullYear() === Number(ano) &&
    d.getUTCMonth() === Number(mes) - 1 &&
    d.getUTCDate() === Number(dia)
  return ok && Number(ano) >= 1900 && Number(ano) <= 2100 ? `${ano}-${mes}-${dia}` : null
}

/** "R$ 1.234,56" → 1234.56. Devolve null se não for um valor. */
export function moedaParaNumero(valor: string): number | null {
  const limpo = valor.replace(/[R$\s.]/g, '').replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(limpo)) return null
  return Number(limpo)
}
