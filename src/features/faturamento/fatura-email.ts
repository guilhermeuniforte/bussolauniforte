// Reconhecer, num e-mail ENVIADO pela equipe, o envio de faturas ao cliente (Módulo 25).
// Funções puras, para testar. A gravação fica em integrations/email/outlook/emails/enviados.ts.

/** Palavras de fatura/boleto no assunto, no corpo ou no nome do anexo. */
const PALAVRAS_FATURA =
  /\b(faturas?|boletos?|cobran[cç]as?|averba[cç](?:[aã]o|[oõ]es)|2[ªa]\s*via|segunda\s+via|parcelas?\s+mensa(?:l|is))\b/i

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

/** Mesmo jeito de `seguranca.normalizar_numero` e de `normalizarNumero` (reconhecer.ts). */
function normalizar(n: string) {
  return n
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/^0+/, '')
}

/**
 * Números que podem ser de apólice (6 ou mais dígitos, com pontos, traços ou barras),
 * já normalizados. Datas e valores em R$ ficam de fora.
 */
export function numerosNoTexto(...textos: string[]): string[] {
  const achados = new Set<string>()
  for (const t of textos) {
    const semDatasValores = t
      .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ')
      .replace(/R\$\s*[\d.,]+/gi, ' ')
    for (const m of semDatasValores.matchAll(/\b\d[\d.\-/]{4,}\d\b/g)) {
      const n = normalizar(m[0])
      if (n.replace(/\D/g, '').length >= 6) achados.add(n)
    }
  }
  return [...achados].slice(0, 30)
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
