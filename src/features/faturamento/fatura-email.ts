// Reconhecer, num e-mail ENVIADO pela equipe, o envio de faturas ao cliente (Módulo 25).
// Funções puras, para testar. A gravação fica em integrations/email/outlook/emails/enviados.ts.

/** Palavras de fatura/boleto no assunto, no corpo ou no nome do anexo. */
const PALAVRAS_FATURA =
  /\b(faturas?|faturamento|boletos?|cobran[cç]as?|averba[cç](?:[aã]o|[oõ]es)|2[ªa]\s*via|segunda\s+via|parcelas?\s+mensa(?:l|is))\b/i

/** Anexo que pode ser uma fatura: PDF (ou imagem) que não esteja embutido no corpo. */
export function anexoDeFatura(a: { name: string; contentType?: string; isInline?: boolean }) {
  if (a.isInline) return false
  return /pdf|image\/(png|jpe?g)/i.test(a.contentType ?? '') || /\.(pdf|png|jpe?g)$/i.test(a.name)
}

export type EmailEnviado = {
  assunto: string
  corpo: string
  anexos: { name: string; contentType?: string; isInline?: boolean }[]
}

/** É um e-mail de fatura? Precisa de anexo e de uma palavra de fatura em algum lugar. */
export function pareceFatura(e: EmailEnviado): boolean {
  const anexos = e.anexos.filter(anexoDeFatura)
  if (anexos.length === 0) return false
  if (/^\s*(enc|fw|fwd|res|re)\s*:/i.test(e.assunto) && !PALAVRAS_FATURA.test(e.assunto)) {
    // Resposta/encaminhamento só conta se o próprio assunto falar de fatura.
    return false
  }
  return [e.assunto, e.corpo.slice(0, 4000), ...anexos.map((a) => a.name)].some((t) =>
    PALAVRAS_FATURA.test(t),
  )
}

/** Texto para procurar números de apólice: maiúsculas, só letras e números (como no banco). */
export function textoParaBusca(...textos: (string | null | undefined)[]): string {
  return textos
    .map((t) => (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .join(' ')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, 120_000)
}

const MESES_NOME = [
  'JANEIRO',
  'FEVEREIRO',
  'MARCO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO',
]

/**
 * Mês da averbação escrito no e-mail ou na fatura: "FATURAMENTO 10/2026", "Averbação do Mês:
 * 10/2026", "Competência: 10/2026", "OUTUBRO/26" (texto do PDF) ou "-10-2026-" (nome do arquivo).
 */
export function competenciaDoEmail(...textos: string[]): string | null {
  const t = textos.join('\n')
  const m =
    /averba[cç][aã]o\s+(?:do\s+)?m[eê]s\s*:?\s*(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})/i.exec(t) ??
    /faturamento\s+(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})/i.exec(t) ??
    /compet[eê]ncia\s*:?\s*(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})/i.exec(t)
  if (m) return `${m[2]}-${m[1]!.padStart(2, '0')}-01`
  const semAcento = t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
  const nome = new RegExp(`\\b(${MESES_NOME.join('|')})\\s*\\/\\s*(\\d{4}|\\d{2})\\b`).exec(
    semAcento,
  )
  if (nome) {
    const mes = MESES_NOME.indexOf(nome[1]!) + 1
    const ano = nome[2]!.length === 2 ? `20${nome[2]}` : nome[2]!
    return `${ano}-${String(mes).padStart(2, '0')}-01`
  }
  const arquivo = /[-_](0[1-9]|1[0-2])[-_](20\d{2})[-_.]/.exec(t)
  return arquivo ? `${arquivo[2]}-${arquivo[1]}-01` : null
}

/** Lembrete de pagamento/vencimento não é o envio da fatura (não marca nada). */
export function ehLembrete(assunto: string): boolean {
  return /\blembrete\b|\baviso\s+de\s+vencimento\b|\bfatura\s+(?:em\s+aberto|vencida)\b/i.test(
    assunto,
  )
}

const valorBr = (v: string) => Number(v.replace(/\./g, '').replace(',', '.'))
const dataBr = (d: string, m: string, a: string) =>
  `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/**
 * Vencimento pelo fator da linha digitável. O fator voltou a 1000 em 22/02/2025 (FEBRABAN);
 * fica a data mais perto da referência (dia do e-mail).
 */
export function vencimentoPeloFator(fator: number, referencia: string): string | null {
  if (fator < 1000) return null
  const antiga = somarDias('1997-10-07', fator)
  const nova = somarDias('2025-02-22', fator - 1000)
  const dist = (iso: string) =>
    Math.abs(new Date(`${iso}T12:00:00Z`).getTime() - new Date(`${referencia}T12:00:00Z`).getTime())
  return dist(nova) <= dist(antiga) ? nova : antiga
}

export type Boleto = {
  valor: number | null
  vencimento: string | null
  premio_liquido: number | null
  iof: number | null
}

/**
 * Teto de sanidade para o valor de uma fatura mensal (R$ 2 milhões). Acima disso é leitura errada
 * do PDF (números grudados), não fatura: o valor fica em branco para ser lançado à mão.
 */
export const VALOR_MAXIMO_FATURA = 2_000_000

/** Dígito verificador módulo 10 (campos da linha digitável do boleto). */
function modulo10(numeros: string) {
  let soma = 0
  let peso = 2
  for (let i = numeros.length - 1; i >= 0; i--) {
    const p = Number(numeros[i]) * peso
    soma += Math.floor(p / 10) + (p % 10)
    peso = peso === 2 ? 1 : 2
  }
  return (10 - (soma % 10)) % 10
}

/**
 * Só aceita a linha digitável de boleto bancário de verdade: moeda real (9) e os três campos com
 * o dígito verificador certo. Sem isso, uma sequência de números qualquer do PDF virava "valor"
 * (houve fatura lida como R$ 923 milhões).
 */
export function linhaDigitavelValida(dig: string): boolean {
  if (!/^\d{47}$/.test(dig) || dig[3] !== '9') return false
  return (
    modulo10(dig.slice(0, 9)) === Number(dig[9]) &&
    modulo10(dig.slice(10, 20)) === Number(dig[20]) &&
    modulo10(dig.slice(21, 31)) === Number(dig[31])
  )
}

/**
 * Lê valor e vencimento de uma fatura/boleto em texto (PDF ou corpo do e-mail). O valor é
 * sempre o do BOLETO quando ele existe:
 * 1º a linha digitável (47 dígitos: os 10 últimos são o valor em centavos e os 4 antes, o fator
 *    de vencimento);
 * 2º "Valor Documento" / "Valor Cobrado" do boleto;
 * 3º "Total a pagar" / "Valor total" da fatura — fica o MAIOR valor logo depois do rótulo, porque
 *    alguns PDFs (ex.: Sura) põem IOF e total lado a lado depois dos rótulos.
 */
export function lerBoleto(texto: string, referencia: string): Boleto {
  const r: Boleto = { valor: null, vencimento: null, premio_liquido: null, iof: null }
  const linha = /\b\d{5}[.\s]?\d{5}\s*\d{5}[.\s]?\d{6}\s*\d{5}[.\s]?\d{6}\s*\d\s*\d{14}\b/.exec(
    texto,
  )
  if (linha && linhaDigitavelValida(linha[0].replace(/\D/g, ''))) {
    const dig = linha[0].replace(/\D/g, '')
    const valor = Number(dig.slice(37)) / 100
    if (valor > 0 && valor <= VALOR_MAXIMO_FATURA) r.valor = valor
    r.vencimento = vencimentoPeloFator(Number(dig.slice(33, 37)), referencia)
  }
  const dinheiro = String.raw`(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2})`
  /** Maior valor em dinheiro nos ~160 caracteres depois de um dos rótulos. */
  const depoisDe = (rotulos: string) => {
    let maior: number | null = null
    for (const m of texto.matchAll(new RegExp(rotulos, 'gi'))) {
      const trecho = texto.slice(m.index! + m[0].length, m.index! + m[0].length + 160)
      for (const v of trecho.matchAll(new RegExp(dinheiro, 'g'))) {
        const n = valorBr(v[1]!)
        if (n > 0 && n <= VALOR_MAXIMO_FATURA && (maior === null || n > maior)) maior = n
      }
    }
    return maior
  }
  if (r.valor === null)
    r.valor = depoisDe(
      String.raw`\(=\)\s*valor\s+(?:do\s+)?documento|\(=\)\s*valor\s+cobrado|valor\s+do\s+documento`,
    )
  if (r.valor === null)
    r.valor = depoisDe(
      String.raw`total\s+a\s+pagar|valor\s+a\s+pagar|valor\s+total|pr[eê]mio\s+total|valor\s+da\s+fatura|valor\s+cobrado|valor\s+documento`,
    )
  if (r.vencimento === null) {
    const v = /vencimento\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(texto)
    if (v) r.vencimento = dataBr(v[1]!, v[2]!, v[3]!)
  }
  const liq = new RegExp(String.raw`pr[eê]mio\s+l[ií]quido\s*:?\s*${dinheiro}`, 'i').exec(texto)
  if (liq) r.premio_liquido = valorBr(liq[1]!)
  const iof = new RegExp(String.raw`\bI\.?O\.?F\.?\b[^\d\n]{0,25}${dinheiro}`, 'i').exec(texto)
  if (iof) r.iof = valorBr(iof[1]!)
  return r
}

/** Destinatários de fora da corretora, em minúsculas e sem repetir. */
export function destinatariosExternos(enderecos: (string | undefined | null)[], dominio: string) {
  const sufixo = `@${dominio.toLowerCase()}`
  return [
    ...new Set(
      enderecos
        .map((e) => (e ?? '').trim().toLowerCase())
        .filter((e) => e.includes('@') && !e.endsWith(sufixo)),
    ),
  ]
}

// ---------------------------------------------------------------- Fila de faturas (Módulo 25.3)

export type CandidataFatura = {
  remetente: string
  destinatarios: (string | null | undefined)[]
  assunto: string
  corpo: string
  temAnexo: boolean
}

/** Quem manda as faturas aos clientes (decisão de 11/12/2026, D159). */
export const REMETENTES_FATURA = [
  'centralderelacionamento@uniforteseguros.com.br',
  'faturamento@uniforteseguros.com.br',
]

/**
 * Vale pôr na fila? Filtro barato, sem baixar nada: a Central de Relacionamento ou o Faturamento
 * mandou ao cliente (destinatário de fora), com anexo e palavra de fatura, e não é lembrete.
 */
export function ehCandidataFatura(e: CandidataFatura, dominio: string): boolean {
  if (!e.temAnexo) return false
  if (!REMETENTES_FATURA.includes(e.remetente.trim().toLowerCase())) return false
  if (destinatariosExternos(e.destinatarios, dominio).length === 0) return false
  if (ehLembrete(e.assunto)) return false
  return pareceFatura({ assunto: e.assunto, corpo: e.corpo, anexos: [{ name: 'x.pdf' }] })
}

/**
 * Chave do e-mail na fila: o mesmo e-mail chega na caixa de várias pessoas (Francisco e Marco
 * Túlio em cópia) e precisa entrar uma vez só. Remetente + hora do envio (ao segundo) + assunto.
 */
export function chaveFatura(remetente: string, enviadoEm: string, assunto: string): string {
  const hora = new Date(enviadoEm).toISOString().slice(0, 19)
  const texto = assunto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
  return `${remetente.toLowerCase()}|${hora}|${texto}`.slice(0, 500)
}

/** Início da varredura: 1º dia do mês anterior, nunca antes de dezembro/2026 (D157). */
export function inicioVarredura(hoje: string, primeiroMes = '2026-12'): string {
  const [a, m] = hoje.slice(0, 7).split('-').map(Number)
  const ant = new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7)
  const mes = ant < primeiroMes ? primeiroMes : ant
  return `${mes}-01T03:00:00Z`
}

/** Senha de PDF protegido pelo documento do cliente: os 4 primeiros dígitos do CPF/CNPJ. */
export function senhasDoDocumento(documento: string | null | undefined): string[] {
  const digitos = (documento ?? '').replace(/\D/g, '')
  const alfa = (documento ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  return [...new Set([digitos.slice(0, 4), alfa.slice(0, 4)])].filter((s) => s.length === 4)
}

export type ItemDemonstrativo = {
  /** Ramo como aparece no PDF (ex.: "654-RCTR-C"). */
  ramo: string
  /** Sucursal/apólice só com dígitos (o número da apólice vem dentro, ex.: 6-10654060040052150011). */
  apolice: string
  premio_liquido: number | null
  iof: number | null
  valor: number | null
}

/**
 * Demonstrativo de prêmios da fatura de transportes da Porto Seguro: uma coluna por ramo
 * (RCTR-C e RC-DC vêm na mesma fatura e no mesmo boleto) e, quando há mais de um, a coluna
 * "Totais". Devolve um item por ramo, com o prêmio de cada um.
 */
export function lerDemonstrativoPorto(texto: string): ItemDemonstrativo[] {
  const inicio = texto.search(/demonstrativo\s+de\s+pr[eê]mios/i)
  if (inicio < 0) return []
  const trecho = texto.slice(inicio, inicio + 3000)
  const fimTotal = /pr[eê]mio\s+total[^\n]*/i.exec(trecho)
  const bloco = fimTotal ? trecho.slice(0, fimTotal.index + fimTotal[0].length) : trecho
  const corte = bloco.search(/sucursal\s*\/\s*ap[oó]lice/i)
  const cabecalho = corte >= 0 ? bloco.slice(0, corte) : bloco
  const ramos = (cabecalho.match(/\b\d{2,4}-[A-Z][A-Z0-9-]*(?: [A-Z][A-Z0-9-]*)*/g) ?? []).map(
    (r) => r.trim(),
  )
  if (!ramos.length) return []
  const apolices =
    /sucursal\s*\/\s*ap[oó]lice([^\n]*)/i
      .exec(bloco)?.[1]
      ?.match(/[\d.\-/]{8,}/g)
      ?.map((x) => x.replace(/\D/g, '')) ?? []
  const valores = (rotulo: RegExp) => {
    const linha = rotulo.exec(bloco)?.[1] ?? ''
    const nums = [...linha.matchAll(/\d{1,3}(?:\.\d{3})*,\d{2}/g)].map((m) => valorBr(m[0]))
    // Com mais de um ramo, o último número é a coluna "Totais".
    return ramos.length > 1 && nums.length === ramos.length + 1 ? nums.slice(0, -1) : nums
  }
  const liq = valores(/pr[eê]mio\s+l[ií]quido([^\n]*)/i)
  const iof = valores(/\bI\.?O\.?F\.?([^\n]*)/i)
  const tot = valores(/pr[eê]mio\s+total([^\n]*)/i)
  return ramos.map((ramo, i) => ({
    ramo,
    apolice: apolices[i] ?? '',
    premio_liquido: liq.length === ramos.length ? liq[i]! : null,
    iof: iof.length === ramos.length ? iof[i]! : null,
    valor: tot.length === ramos.length ? tot[i]! : null,
  }))
}

/** Item do demonstrativo de uma apólice: pelo número dentro da sucursal/apólice ou pelo ramo. */
export function itemDaApolice(
  itens: ItemDemonstrativo[],
  apolice: { numero: string | null; ramo: string | null },
): ItemDemonstrativo | null {
  const num = (apolice.numero ?? '').replace(/\D/g, '').replace(/^0+/, '')
  if (num.length >= 5) {
    const achados = itens.filter((i) => i.apolice.includes(num))
    if (achados.length === 1) return achados[0]!
  }
  const chave = (t: string) => t.toUpperCase().replace(/[^A-Z]/g, '')
  const ramo = chave(apolice.ramo ?? '')
  if (!ramo) return null
  const porRamo = itens.filter((i) => chave(i.ramo.replace(/^\d+-/, '')) === ramo)
  return porRamo.length === 1 ? porRamo[0]! : null
}
