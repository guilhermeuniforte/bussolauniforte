/**
 * Assunto dos e-mails de sinistro de transporte (Módulo 43), no padrão da Uniforte e da Serra:
 * "AV. DE SINISTRO / EST. PREJUÍZO: R$ 50.000,00 / SEG.: RODOSUL EXPRESS LTDA / VÍNCULO: ... /
 *  ALLIANZ: 323648514 / CAUSA: AVARIA / SERRA: 212578". Funções puras, para testar.
 */
export type SinistroTransporteLido = {
  segurado: string | null
  prejuizo: number | null
  serra: string | null
  seguradora: string | null
  numeroSeguradora: string | null
  causa: string | null
}

const SEGURADORAS = [
  'ALLIANZ',
  'SOMPO',
  'BERKLEY',
  'YELUM',
  'AIG',
  'TOKIO',
  'PORTO',
  'SURA',
  'MAPFRE',
  'HDI',
  'ZURICH',
  'AKAD',
  'FATOR',
  'MITSUI',
  'BRADESCO',
  'CHUBB',
  'AXA',
  'EZZE',
  'SWISS',
]

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()

const moeda = (v: string) => Number(v.replace(/\./g, '').replace(',', '.'))

/** Lê o assunto. Devolve null se não parecer um sinistro de transporte. */
export function lerAssuntoSinistroTransporte(assunto: string): SinistroTransporteLido | null {
  const t = semAcento(assunto).replace(/\s+/g, ' ')
  if (!/SINISTRO|PREJUIZO|SERRA/.test(t)) return null
  const campo = (re: RegExp) => re.exec(t)?.[1]?.trim() ?? null
  const segurado = campo(/\bSEG(?:URADO)?\.?\s*:\s*([^/]+?)(?=\s*\/|$)/)
  const prejuizoTxt = campo(/PREJUIZO\s*:?\s*R\$\s*([\d.]+,\d{2})/)
  const serra =
    campo(/\bSERRA\s*(?:N[ºO°]?\.?)?\s*:?\s*(\d{6})/) ?? campo(/\bN[ºO°]\s*SERRA\s*:?\s*(\d{6})/)
  let seguradora: string | null = null
  let numeroSeguradora: string | null = null
  for (const s of SEGURADORAS) {
    const m = new RegExp(
      String.raw`\b${s}(?: SEGUROS)?\s*(?:N[ºO°]?\.?)?\s*:?\s*([A-Z]{0,3}\d{6,15})\b`,
    ).exec(t)
    if (m) {
      seguradora = s
      numeroSeguradora = m[1]!
      break
    }
  }
  if (!numeroSeguradora) {
    numeroSeguradora = campo(/\bN[ºO°]\s*SEG\.?\s*:?\s*([A-Z]{0,3}\d{6,15})/)
    seguradora =
      seguradora ?? SEGURADORAS.find((s) => new RegExp(String.raw`\b${s}\b`).test(t)) ?? null
  }
  const causa = campo(/\bCAUSA\s*:\s*([^/]+?)(?=\s*\/|$)/)
  const lido = {
    segurado: segurado && segurado.length >= 4 ? segurado : null,
    prejuizo: prejuizoTxt ? moeda(prejuizoTxt) : null,
    serra,
    seguradora,
    numeroSeguradora,
    causa,
  }
  return lido.segurado || lido.serra || lido.numeroSeguradora ? lido : null
}

/** Causa de RC-DC (desvio de carga): roubo, furto, apropriação, extravio, desvio. */
export const causaDeDesvio = (causa: string | null) =>
  !!causa && /ROUBO|FURTO|APROPRIA|EXTRAVIO|DESVIO|DESAPARECIMENTO/.test(semAcento(causa))
