/**
 * Fluxo do seguro (Módulo 41): etapas e reconhecimento pelo e-mail, por regras (sem IA).
 * cotação solicitada → em tratativa → propostas liberadas → propostas apresentadas → seguro fechado
 * → proposta efetivada → (aguardando emissão) → apólice emitida → enviada ao segurado → averbando
 * → fatura gerada.
 */

export const ETAPAS_JORNADA = {
  cotacao_solicitada: 'Cotação solicitada',
  tratativa: 'Em tratativa',
  propostas_liberadas: 'Propostas liberadas',
  propostas_apresentadas: 'Propostas apresentadas',
  fechado: 'Seguro fechado',
  efetivada: 'Proposta efetivada',
  emitida: 'Apólice emitida',
  enviada_segurado: 'Enviada ao segurado',
  averbando: 'Averbando',
  fatura: 'Fatura gerada',
} as const
export type EtapaJornada = keyof typeof ETAPAS_JORNADA
export const ORDEM_JORNADA = Object.keys(ETAPAS_JORNADA) as EtapaJornada[]

/** Etapa que não vem de e-mail: entre a efetivação e a emissão. */
export const AGUARDANDO_EMISSAO = 'Aguardando emissão'

export type EmailParaJornada = {
  assunto: string
  /** Começo do texto (o novo, sem a conversa citada, de preferência). */
  corpo: string
  categoria: string | null
  /** Quem mandou: seguradora, alguém da Uniforte (interno) ou de fora (cliente). */
  de: 'seguradora' | 'interno' | 'externo'
  /** Há destinatário de fora (cliente) além da Uniforte e das seguradoras. */
  paraCliente: boolean
  /** Nomes dos anexos. */
  anexos: string[]
}

const norm = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ')

const RESPOSTA = /^\s*((re|res|fw|fwd|enc|rv|tr)\s*:\s*)+/i

/** Etapa do fluxo que o e-mail comprova (ou null). */
export function etapaJornada(e: EmailParaJornada): EtapaJornada | null {
  const assunto = norm(e.assunto)
  const semResposta = assunto.replace(RESPOSTA, '')
  const corpo = norm(e.corpo.slice(0, 1500))
  const anexos = norm(e.anexos.join(' '))
  const temProposta = /proposta|cotacao|orcamento|calculo/.test(anexos)

  if (/averba/.test(assunto) && !/fatura|boleto/.test(assunto)) return 'averbando'
  if (
    e.categoria === 'apolice_emitida' ||
    /apresentacao (dos |de )?seguros?|apolice emitida/.test(semResposta)
  )
    return e.paraCliente ? 'enviada_segurado' : 'emitida'
  if (/efetiva/.test(semResposta)) return 'efetivada'
  if (
    e.de === 'externo' &&
    /pode (fechar|seguir|emitir|efetivar)|de acordo|vamos fechar|aprovad|aceit|fechado|autorizo/.test(
      corpo,
    )
  )
    return 'fechado'
  if (/fechamento|clicksign|assinad/.test(semResposta) || /clicksign/.test(anexos)) return 'fechado'
  if (
    e.de === 'interno' &&
    e.paraCliente &&
    (temProposta || /apresentacao (de |das )?propostas?|orcamento/.test(semResposta))
  )
    return 'propostas_apresentadas'
  if (!e.paraCliente && temProposta && (e.de === 'seguradora' || e.de === 'interno'))
    return 'propostas_liberadas'
  if (e.categoria === 'cotacao' || /cotac|orcamento|atendimento uniforte/.test(semResposta))
    return RESPOSTA.test(e.assunto) ? 'tratativa' : 'cotacao_solicitada'
  return null
}

/** Etapa atual a partir das etapas registradas (a mais avançada); entre efetivada e emitida, aguardando. */
export function etapaAtual(registradas: string[]): { etapa: EtapaJornada | null; rotulo: string } {
  const feitas = ORDEM_JORNADA.filter((e) => registradas.includes(e))
  const ultima = feitas[feitas.length - 1] ?? null
  if (!ultima) return { etapa: null, rotulo: '—' }
  return {
    etapa: ultima,
    rotulo: ultima === 'efetivada' ? AGUARDANDO_EMISSAO : ETAPAS_JORNADA[ultima],
  }
}
