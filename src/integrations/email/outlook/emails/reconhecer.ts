/**
 * Reconhecimento de e-mails de seguro, por regras (modo gratuito, sem IA). Tudo puro, para testar.
 * Entrada: remetente, assunto, corpo e o texto dos PDFs. Saída: tipo do e-mail, números achados e
 * de quem veio (seguradora, cliente, colega).
 */
import { cnpjValido, cpfValido } from '@/lib/br/validacoes'

export type Categoria =
  'apolice_emitida' | 'endosso' | 'sinistro' | 'boleto' | 'renovacao' | 'cotacao'

export type ModeloLeitura = {
  seguradora_id: string | null
  categoria: Categoria
  assunto_contem: string | null
  regex_apolice: string | null
  regex_sinistro: string | null
  regex_endosso: string | null
}

export type ContextoEmail = {
  seguradoras: { id: string; nome: string; dominios: string[] }[]
  clientes: { email: string; cliente_id: string }[]
  modelos: ModeloLeitura[]
  dominioInterno?: string
}

export type Reconhecido = {
  categoria: Categoria | null
  seguradoraId: string | null
  seguradoraNome: string | null
  clienteRemetenteId: string | null
  interno: boolean
  apolices: string[] // números normalizados (apólice ou proposta)
  apolicesTexto: string[] // como apareceram (para gravar o número da apólice emitida)
  sinistros: string[]
  endossos: string[]
  documentos: string[] // CPF/CNPJ válidos, só letras e números
  placas: string[]
  tipoEndosso: string
  dataOcorrencia: string | null // aaaa-mm-dd
}

/** Minúsculas, sem acento, espaços simples. */
export function normalizarTexto(t: string) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ')
}

/** Mesmo critério do banco (seguranca.normalizar_numero): só letras e números, sem zeros à esquerda. */
export function normalizarNumero(n: string) {
  return n
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/^0+/, '')
}

export function dominioDe(email: string) {
  return (email.split('@')[1] ?? '').toLowerCase().trim()
}

const pertence = (dominio: string, base: string) => dominio === base || dominio.endsWith(`.${base}`)

// Ordem importa: o primeiro que bater vence.
const CATEGORIAS: [Categoria, RegExp][] = [
  // "Apresentação dos seguros contratados" (apólices emitidas, para o cliente) não é sinistro.
  ['apolice_emitida', /apresentacao (dos |de )?seguros?/],
  ['sinistro', /\bsinistros?\b|aviso de sinistro|regulac|indeniza/],
  ['endosso', /\bendossos?\b/],
  ['renovacao', /\brenovac/],
  ['boleto', /\bboletos?\b|2a via|segunda via|\bfatura\b|cobranca|debito automatico|\bparcelas?\b/],
  [
    'apolice_emitida',
    /\bapolice\b.{0,40}\b(emitida|emissao|digital|anexa|em anexo|disponivel)|emissao d[ae] apolice|segue (a )?apolice|envio d[ae] apolice|apolice (n|no|numero)\b|apresentacao (dos |de )?seguros?/,
  ],
  ['cotacao', /\bcotac|\bcalculo\b|\borcamento|\bproposta\b|\befetivac/],
]

export function detectarCategoria(
  assunto: string,
  corpo: string,
  modelos: ModeloLeitura[],
  seguradoraId: string | null,
): Categoria | null {
  const a = normalizarTexto(assunto)
  // Regras da seguradora (Cadastros → Leitura de e-mails) vêm antes das gerais.
  for (const m of modelos) {
    if (m.seguradora_id && m.seguradora_id !== seguradoraId) continue
    if (m.assunto_contem && a.includes(normalizarTexto(m.assunto_contem))) return m.categoria
  }
  for (const [c, re] of CATEGORIAS) if (re.test(a)) return c
  const inicio = normalizarTexto(corpo.slice(0, 1500))
  for (const [c, re] of CATEGORIAS) if (re.test(inicio)) return c
  return null
}

const ROTULO_NUMERO = String.raw`(?:n[º°o]\.?|n\.|nr\.?|numero|número|no\.?|#)?\s*[:\-–]?\s*`

const DATA = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/

/** Valores do 1º grupo de captura com pelo menos `minDigitos` dígitos (datas não contam). */
function capturar(texto: string, re: RegExp, minDigitos = 4) {
  const achados: string[] = []
  for (let m = re.exec(texto); m; m = re.exec(texto)) {
    const v = (m[1] ?? '').trim()
    if (DATA.test(v)) continue
    if ((v.match(/\d/g) ?? []).length >= minDigitos) achados.push(v)
  }
  return achados
}

function regexDoModelo(fonte: string | null) {
  if (!fonte) return null
  try {
    const re = new RegExp(fonte, 'gi')
    return re
  } catch {
    return null
  }
}

const TIPOS_ENDOSSO: [string, RegExp][] = [
  ['cancelamento', /cancelament/],
  ['substituicao_veiculo', /substituic.{0,20}(veiculo|carro|caminhao)|troca de veiculo/],
  ['inclusao_item', /inclus/],
  ['exclusao_item', /exclus/],
  ['alteracao_cobertura', /cobertura/],
  ['alteracao_vigencia', /vigencia/],
  ['alteracao_cadastral', /cadastr|endereco|correc.{0,10}nome/],
]

const unicos = <T>(l: T[]) => [...new Set(l)]

/** Reconhece o e-mail inteiro (assunto + corpo + texto dos PDFs). */
export function reconhecer(
  email: { remetente: string; assunto: string; corpo: string; textosPdf: string[] },
  ctx: ContextoEmail,
): Reconhecido {
  const dominio = dominioDe(email.remetente)
  const seguradora =
    ctx.seguradoras.find((s) => s.dominios.some((d) => d && pertence(dominio, d))) ?? null
  const cliente = ctx.clientes.find((c) => c.email === email.remetente.toLowerCase()) ?? null
  const interno = !!ctx.dominioInterno && pertence(dominio, ctx.dominioInterno)

  const texto = [email.assunto, email.corpo, ...email.textosPdf].join('\n')
  const t = texto.normalize('NFC')

  const apolicesTexto = unicos([
    ...capturar(
      t,
      new RegExp(String.raw`ap[oó]lice\s*${ROTULO_NUMERO}([0-9][0-9.\-/ ]{3,28}[0-9])`, 'gi'),
    ),
    ...capturar(
      t,
      new RegExp(String.raw`proposta\s*${ROTULO_NUMERO}([0-9][0-9.\-/ ]{3,28}[0-9])`, 'gi'),
    ),
  ])
  let sinistros = capturar(
    t,
    new RegExp(String.raw`sinistro\s*${ROTULO_NUMERO}([0-9A-Z][0-9A-Z.\-/]{3,28}[0-9])`, 'gi'),
  )
  let endossos = capturar(
    t,
    new RegExp(String.raw`endosso\s*${ROTULO_NUMERO}([0-9](?:[0-9.\-/]{0,20}[0-9])?)\b`, 'gi'),
    1,
  )

  // Expressões da seguradora (com um grupo de captura).
  const extras = { apolice: [] as string[], sinistro: [] as string[], endosso: [] as string[] }
  for (const m of ctx.modelos) {
    if (m.seguradora_id && m.seguradora_id !== seguradora?.id) continue
    for (const [campo, fonte] of [
      ['apolice', m.regex_apolice],
      ['sinistro', m.regex_sinistro],
      ['endosso', m.regex_endosso],
    ] as const) {
      const re = regexDoModelo(fonte)
      if (re) extras[campo].push(...capturar(t, re, campo === 'endosso' ? 1 : 4))
    }
  }
  const todasApolices = unicos([...apolicesTexto, ...extras.apolice])
  sinistros = unicos([...sinistros, ...extras.sinistro])
  endossos = unicos([...endossos, ...extras.endosso])

  const documentos = unicos(
    [
      ...t.matchAll(
        /\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2})\b/g,
      ),
    ]
      .map((m) => m[1]!)
      .filter((d) => cpfValido(d) || cnpjValido(d))
      .map((d) => d.toUpperCase().replace(/[^0-9A-Z]/g, '')),
  )
  const placas = unicos(
    [...t.matchAll(/\b([A-Z]{3})-?(\d[A-Z0-9]\d{2})\b/g)].map((m) => `${m[1]}${m[2]}`),
  )

  const n = normalizarTexto(texto)
  const tipoEndosso = TIPOS_ENDOSSO.find(([, re]) => re.test(n))?.[0] ?? 'outro'
  const data =
    /data (?:do sinistro|da ocorrencia|do evento|do acidente)\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(
      n,
    )

  return {
    categoria: detectarCategoria(email.assunto, email.corpo, ctx.modelos, seguradora?.id ?? null),
    seguradoraId: seguradora?.id ?? null,
    seguradoraNome: seguradora?.nome ?? null,
    clienteRemetenteId: cliente?.cliente_id ?? null,
    interno,
    apolices: unicos(todasApolices.map(normalizarNumero).filter((x) => x.length >= 4)),
    apolicesTexto: todasApolices,
    sinistros: unicos(sinistros.map(normalizarNumero)),
    endossos: unicos(endossos.map((e) => e.trim())),
    documentos,
    placas,
    tipoEndosso,
    dataOcorrencia: data ? `${data[3]}-${data[2]}-${data[1]}` : null,
  }
}

/** Vale a pena olhar os anexos? (filtro barato antes de baixar PDFs) */
export function valeOlhar(
  r: Pick<
    Reconhecido,
    'categoria' | 'seguradoraId' | 'clienteRemetenteId' | 'interno' | 'apolices' | 'sinistros'
  >,
) {
  return !!(
    r.seguradoraId ||
    r.clienteRemetenteId ||
    r.categoria ||
    r.apolices.length ||
    r.sinistros.length
  )
}

export const TIPO_DOCUMENTO: Record<Categoria | 'outro' | 'cliente', string> = {
  apolice_emitida: 'Apólice',
  endosso: 'Endosso',
  sinistro: 'Aviso de sinistro',
  boleto: 'Boleto',
  renovacao: 'Cotação',
  cotacao: 'Cotação',
  outro: 'Outro',
  cliente: 'Outro',
}

export const ROTULO_CATEGORIA: Record<Categoria | 'outro' | 'cliente', string> = {
  apolice_emitida: 'Apólice emitida',
  endosso: 'Endosso',
  sinistro: 'Sinistro',
  boleto: 'Boleto/parcela',
  renovacao: 'Renovação',
  cotacao: 'Cotação',
  outro: 'Documento',
  cliente: 'E-mail de cliente',
}

// ------------------------------------------------------------- Prospects (Módulo 39)

const SUFIXOS = new Set([
  'LTDA',
  'ME',
  'EPP',
  'EIRELI',
  'SA',
  'S',
  'A',
  'DE',
  'DA',
  'DO',
  'DOS',
  'DAS',
  'E',
])
const GENERICAS = new Set([
  'TRANSPORTES',
  'TRANSPORTE',
  'LOGISTICA',
  'COMERCIO',
  'SERVICOS',
  'EXPRESS',
  'CARGAS',
  'EMPRESA',
  'INDUSTRIA',
  'RODOVIARIO',
  'DISTRIBUIDORA',
  'ARMAZENS',
  'LOCACOES',
  'SOLUCOES',
])
const palavras = (t: string) =>
  normalizarTexto(t)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)

/**
 * A razão social (ou o nome fantasia) da empresa do CNPJ aparece no assunto? Evita cadastrar a
 * seguradora, a corretora parceira ou outra empresa citada no e-mail. Precisa de pelo menos uma
 * palavra própria (não genérica) e de todas as palavras próprias presentes no assunto.
 */
export function nomeBateComAssunto(nomes: (string | null | undefined)[], assunto: string) {
  const doAssunto = new Set(palavras(assunto))
  return nomes.some((nome) => {
    const proprias = palavras(nome ?? '').filter(
      (w) => !SUFIXOS.has(w) && !/^\d+$/.test(w) && w.length >= 2,
    )
    const fortes = proprias.filter((w) => !GENERICAS.has(w))
    if (!fortes.length || fortes.join('').length < 5) return false
    return proprias.every((w) => doAssunto.has(w))
  })
}

/** Etapa da oportunidade pelo e-mail: cotação, proposta enviada ou negociação (efetivação/emitida). */
export function etapaDoEmail(categoria: Categoria | null, assunto: string) {
  const a = normalizarTexto(assunto)
  if (categoria === 'apolice_emitida' || /efetivac|fechamento|emitir|emissao/.test(a))
    return 'negociacao'
  if (/\bproposta\b/.test(a)) return 'proposta_enviada'
  return 'cotacao'
}

const NAO_NOME = new Set(
  (
    'SEGURO SEGUROS COTACAO COTACOES ORCAMENTO ORCAMENTOS AUTO AUTOMOVEL CARRO MOTO CAMINHAO RESIDENCIAL ' +
    'RESIDENCIA EMPRESARIAL VIDA RENOVACAO PROPOSTA PROPOSTAS APOLICE EMITIDA ATENDIMENTO UNIFORTE ' +
    'EFETIVACAO SOLICITACAO NOVO NOVA ENDOSSO SINISTRO FROTA CONDOMINIO VIAGEM SAUDE ODONTO PREVIDENCIA ' +
    'ATUALIZACAO STATUS URGENTE RES RE ENC FW FWD TR LTDA EPP EIRELI TRANSPORTES TRANSPORTE LOGISTICA ' +
    'PORTO ALLIANZ SOMPO TOKIO MAPFRE HDI ZURICH BRADESCO AZUL SUHAI YELUM ITAU LIBERTY PARA DE ' +
    'EMBARQUE ESPORADICO CURSO AVERBACAO AVERBACOES CLAUDE REFORMA COMPRA INVESTIMENTO INVESTIMENTOS ' +
    'FATURA FATURAMENTO BOLETO RELATORIO REUNIAO TREINAMENTO CONTRATO PEDIDO ENVIO DOCUMENTOS ' +
    'ME MEI SA CIA COMERCIO SERVICOS INDUSTRIA'
  ).split(' '),
)

/**
 * Nome de pessoa no assunto (prospect pessoa física, Módulo 41): o trecho entre separadores
 * ("Cotação seguro auto - Ana Paula Souza") com 3 a 6 palavras só de letras e sem termos de seguro.
 */
export function nomePessoaDoAssunto(assunto: string): string | null {
  const partes = assunto
    .replace(/^\s*((re|res|fw|fwd|enc|rv|tr)\s*:\s*)+/i, '')
    .split(/\s[-–|:/]\s|\s[-–]|[-–]\s|\/\/|\|/)
    .map((p) => p.trim())
  let melhor: string | null = null
  for (const p of partes) {
    const palavras = p.split(/\s+/).filter(Boolean)
    if (palavras.length < 3 || palavras.length > 6) continue
    if (!palavras.every((w) => /^[A-Za-zÀ-ÿ'.]+$/.test(w))) continue
    // Nome próprio: cada palavra com inicial maiúscula (exceto de/da/do/dos/das/e).
    if (!palavras.every((w) => /^(d[aeo]s?|e)$/.test(w) || /^[A-ZÀ-Ý]/.test(w))) continue
    if (palavras.filter((w) => !/^(d[aeo]s?|e)$/i.test(w)).length < 3) continue
    const chaves = palavras.map((w) =>
      normalizarTexto(w)
        .toUpperCase()
        .replace(/[^A-Z]/g, ''),
    )
    if (chaves.some((w) => NAO_NOME.has(w))) continue
    if (!melhor || palavras.length > melhor.split(' ').length) melhor = palavras.join(' ')
  }
  return melhor
}
