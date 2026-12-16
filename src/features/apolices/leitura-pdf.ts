/**
 * Leitura da apólice (ou certificado/declaração de seguro) a partir do texto do PDF (Módulo 40).
 * Por regras, sem IA. Só devolve o que achou com segurança; o que faltar fica para cadastro à mão.
 */

export type SeguradoraLeitura = {
  id: string
  nome: string
  razao_social?: string | null
  cnpj?: string | null
}
export type RamoLeitura = { id: string; nome: string }

export type ApoliceLida = {
  seguradoraId: string | null
  ramoId: string | null
  numeroApolice: string | null
  numeroProposta: string | null
  inicio: string | null // aaaa-mm-dd
  fim: string | null
  premioLiquido: number | null
  iof: number | null
  percentualComissao: number | null
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()

const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Data dd/mm/aaaa (ou dd-mm-aaaa / dd.mm.aaaa) para aaaa-mm-dd; null se inválida. */
export function dataIso(d: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(d.trim())
  if (!m) return null
  const [, dd, mm, aa] = m
  const data = new Date(Date.UTC(Number(aa), Number(mm) - 1, Number(dd)))
  if (data.getUTCDate() !== Number(dd) || data.getUTCMonth() !== Number(mm) - 1) return null
  return `${aa}-${mm!.padStart(2, '0')}-${dd!.padStart(2, '0')}`
}

const DATA_RE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g

/** Vigência: as duas primeiras datas depois de "vigência", "a partir", "começa"... (fim > início). */
export function lerVigencia(texto: string): { inicio: string; fim: string } | null {
  const t = semAcento(texto)
  const marcas = /VIGENCIA|A PARTIR D|COMECA|INICIO D[AEO] VIGENCIA|PERIODO DE COBERTURA|DAS 24/g
  for (let m = marcas.exec(t); m; m = marcas.exec(t)) {
    const trecho = t.slice(m.index, m.index + 320)
    const datas = (trecho.match(DATA_RE) ?? []).map(dataIso).filter((d): d is string => !!d)
    for (let i = 0; i + 1 < datas.length; i++) {
      const ini = datas[i]!
      const fim = datas.slice(i + 1).find((d) => d > ini)
      if (!fim) continue
      const dias = (Date.parse(fim) - Date.parse(ini)) / 86_400_000
      if (dias >= 1 && dias <= 3 * 366) return { inicio: ini, fim }
    }
  }
  return null
}

const NUMERO = String.raw`([A-Z0-9][A-Z0-9./-]{3,30}[A-Z0-9])`
const EH_DATA = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/

/** Primeiro número com 5+ dígitos depois do rótulo (ex.: "Apólice nº 5910018298"). */
function numeroApos(t: string, rotulo: string): string | null {
  const re = new RegExp(`\\b${rotulo}\\s*(?:N[O°º.]*|NUMERO|NR\\.?)?\\s*[:#-]?\\s*${NUMERO}`, 'g')
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const v = m[1]!
    if ((v.match(/\d/g) ?? []).length >= 5 && !EH_DATA.test(v)) return v
  }
  return null
}

/** Número da apólice e da proposta. */
export function lerNumeros(texto: string) {
  const t = semAcento(texto).replace(/[ \t]+/g, ' ')
  const apolice =
    /N[O°º.]*\s*DA\s+APOLICE\s*[:#-]?\s*([A-Z0-9][A-Z0-9./-]{3,30}[A-Z0-9])/.exec(t)?.[1] ??
    numeroApos(t, 'APOLICE')
  const proposta =
    /N[O°º.]*\s*DA\s+PROPOSTA\s*[:#-]?\s*([A-Z0-9][A-Z0-9./-]{3,30}[A-Z0-9])/.exec(t)?.[1] ??
    numeroApos(t, 'PROPOSTA')
  const valido = (v: string | null | undefined) =>
    v && (v.match(/\d/g) ?? []).length >= 5 ? v : null
  return { numeroApolice: valido(apolice), numeroProposta: valido(proposta) }
}

/** Seguradora pelo CNPJ ou pelo nome seguido de "Seguro(s)"/razão social. Ambígua: null. */
export function lerSeguradora(texto: string, seguradoras: SeguradoraLeitura[]): string | null {
  const t = semAcento(texto)
  const digitos = t.replace(/[^0-9]/g, ' ')
  const porCnpj = seguradoras.filter((s) => {
    const c = (s.cnpj ?? '').replace(/\D/g, '')
    return c.length === 14 && (digitos.includes(c) || t.replace(/\D/g, '').includes(`0${c}`))
  })
  if (porCnpj.length === 1) return porCnpj[0]!.id
  const pontos = new Map<string, number>()
  for (const s of seguradoras) {
    const nome = semAcento(s.nome).trim()
    if (nome.length < 3) continue
    const re = new RegExp(`\\b${escapar(nome)}\\b.{0,15}\\bSEGUR`, 'g')
    let n = (t.match(re) ?? []).length
    const razao = semAcento(s.razao_social ?? '').trim()
    if (razao.length >= 8 && t.includes(razao)) n += 2
    if (n) pontos.set(s.id, n)
  }
  const ordem = [...pontos.entries()].sort((a, b) => b[1] - a[1])
  if (!ordem.length || (ordem[1] && ordem[1][1] === ordem[0]![1])) return null
  return ordem[0]![0]
}

/** Ramo pelo nome (RCTR-C, RC-DC, RC-V, Residencial...). O que mais aparece; empate: null. */
export function lerRamo(texto: string, ramos: RamoLeitura[]): string | null {
  const t = ` ${semAcento(texto).replace(/[^A-Z0-9]+/g, ' ')} `
  const pontos = ramos
    .map((r) => {
      const chave = semAcento(r.nome)
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim()
      if (chave.length < 3) return [r.id, 0] as const
      const variantes = new Set([chave, chave.replace(/ /g, '')])
      let n = 0
      for (const v of variantes) n += t.split(` ${v} `).length - 1
      return [r.id, n] as const
    })
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
  if (!pontos.length || (pontos[1] && pontos[1][1] === pontos[0]![1])) return null
  return pontos[0]![0]
}

const moeda = (v: string) => Number(v.replace(/\./g, '').replace(',', '.'))

/** Prêmio líquido e IOF, quando o PDF traz. */
export function lerPremio(texto: string) {
  const t = semAcento(texto)
  const valor = (rotulo: RegExp) => {
    const m = new RegExp(`${rotulo.source}[^0-9]{0,30}(\\d{1,3}(?:\\.\\d{3})*,\\d{2})`).exec(t)
    return m ? moeda(m[1]!) : null
  }
  return { premioLiquido: valor(/PREMIO LIQUIDO/), iof: valor(/\bI\.?O\.?F\b/) }
}

/**
 * Percentual de comissão citado no texto (e-mail ou PDF da proposta): "Comissão: 25%",
 * "comissão de 17,5 %". Fora da faixa 1–50%: ignora. Co-corretagem não conta.
 */
export function lerComissao(texto: string): number | null {
  const t = semAcento(texto)
  const re =
    /COMISS(?:AO|OES)(?: DE CORRETAGEM| DO CORRETOR| DA CORRETORA)?[^0-9%\n]{0,25}?(\d{1,2}(?:[.,]\d{1,2})?)\s*%/g
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const v = Number(m[1]!.replace(',', '.'))
    if (v >= 1 && v <= 50) return v
  }
  return null
}

/** Tudo o que dá para tirar do PDF. */
export function lerApoliceDoPdf(
  texto: string,
  ctx: { seguradoras: SeguradoraLeitura[]; ramos: RamoLeitura[] },
  assunto = '',
): ApoliceLida {
  const vig = lerVigencia(texto)
  return {
    seguradoraId: lerSeguradora(texto, ctx.seguradoras),
    // O ramo do assunto ("APÓLICE EMITIDA RC-DC - ...") vale mais que o texto do PDF, onde
    // palavras como "viagem" aparecem nas condições de qualquer seguro de transporte.
    ramoId: (assunto && lerRamo(assunto, ctx.ramos)) || lerRamo(texto, ctx.ramos),
    ...lerNumeros(texto),
    inicio: vig?.inicio ?? null,
    fim: vig?.fim ?? null,
    ...lerPremio(texto),
    percentualComissao: lerComissao(texto),
  }
}

/** Dá para cadastrar sem chute? */
export const apoliceCompleta = (a: ApoliceLida) =>
  !!(a.seguradoraId && a.ramoId && (a.numeroApolice || a.numeroProposta) && a.inicio && a.fim)
