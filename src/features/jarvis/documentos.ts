/**
 * Jarvis envia documentos da apólice (Módulo 48): "me envia a apólice do auto do Marcos Afonso".
 * Tudo aqui é puro (sem banco): entende o pedido, compara nomes e escolhe a apólice atual.
 */

export type TipoDocumentoPedido = 'apolice' | 'boleto' | 'proposta' | 'endosso'

/** Nome do tipo de documento no cadastro (tabela tipos_documento). */
export const NOME_TIPO: Record<TipoDocumentoPedido, string> = {
  apolice: 'Apólice',
  boleto: 'Boleto',
  proposta: 'Proposta',
  endosso: 'Endosso',
}

export const ROTULO_TIPO: Record<TipoDocumentoPedido, { um: string; artigo: string }> = {
  apolice: { um: 'apólice', artigo: 'a' },
  boleto: { um: 'boleto', artigo: 'o' },
  proposta: { um: 'proposta', artigo: 'a' },
  endosso: { um: 'endosso', artigo: 'o' },
}

export type PedidoDocumento = {
  documento: TipoDocumentoPedido
  /** Chave do ramo pedido (ex.: "auto"); null = qualquer ramo. */
  ramo: string | null
  /** Nome (ou parte) do cliente, sem acento e em minúsculas. */
  termo: string
  /** Palavra que indicou o ramo (pode ser parte do nome: "Loja Silva"); serve de segunda tentativa. */
  palavraRamo?: string
  /** Escolhas feitas nos botões do Jarvis. */
  clienteId?: string
  apoliceId?: string
}

/** Minúsculas, sem acento e sem pontuação. */
export function simplificar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9/ -]/g, ' ')
    .replace(/[-/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// ------------------------------------------------------------------------------------
// Ramos: palavra que a pessoa usa → partes do nome do ramo no cadastro (sem acento)
// ------------------------------------------------------------------------------------

type Ramo = { rotulo: string; palavras: string[]; nomes: string[] }

/** Em ordem: frases mais específicas antes das genéricas ("vida em grupo" antes de "vida"). */
export const RAMOS: Record<string, Ramo> = {
  vida_grupo: {
    rotulo: 'vida em grupo',
    palavras: ['vida em grupo', 'seguro de grupo', 'vg'],
    nomes: ['vida em grupo'],
  },
  garantia_aduaneira: {
    rotulo: 'garantia aduaneira',
    palavras: ['garantia aduaneira', 'aduaneira', 'aduaneiro', 'aduana'],
    nomes: ['garantia aduaneira'],
  },
  rc_ambiental: {
    rotulo: 'RC ambiental',
    palavras: ['rc ambiental', 'ambiental'],
    nomes: ['rc ambiental'],
  },
  rc_profissional: {
    rotulo: 'RC profissional',
    palavras: ['rc profissional', 'responsabilidade profissional'],
    nomes: ['rc profissional'],
  },
  rctr_c: { rotulo: 'RCTR-C', palavras: ['rctr c', 'rctrc', 'rctr'], nomes: ['rctr c'] },
  rc_dc: {
    rotulo: 'RC-DC',
    palavras: ['rcf dc', 'rc dc', 'rcdc', 'rcfdc'],
    nomes: ['rc dc', 'rcf dc'],
  },
  rc_v: { rotulo: 'RC-V', palavras: ['rc v', 'rcv'], nomes: ['rc v'] },
  rcta_c: { rotulo: 'RCTA-C', palavras: ['rcta c', 'rctac', 'rcta'], nomes: ['rcta c'] },
  acidentes: {
    rotulo: 'acidentes pessoais',
    palavras: ['acidentes pessoais', 'acidente pessoal', 'acidentes', 'ap'],
    nomes: ['acidentes pessoais'],
  },
  transporte: {
    rotulo: 'transporte',
    palavras: ['transportes', 'transporte', 'cargas', 'carga', 'mercadorias'],
    nomes: ['rctr c', 'rc dc', 'rcf dc', 'rc v', 'rcta c', 'transporte'],
  },
  caminhao: {
    rotulo: 'caminhão',
    palavras: ['caminhoes', 'caminhao', 'carreta', 'cavalo mecanico', 'truck'],
    nomes: ['caminhao', 'frota', 'auto'],
  },
  frota: { rotulo: 'frota', palavras: ['frotas', 'frota'], nomes: ['frota'] },
  auto: {
    rotulo: 'auto',
    palavras: [
      'automoveis',
      'automovel',
      'auto',
      'carros',
      'carro',
      'veiculos',
      'veiculo',
      'moto',
      'motos',
      'motocicleta',
      'pickup',
      'picape',
    ],
    nomes: ['auto'],
  },
  vida: {
    rotulo: 'vida',
    palavras: ['vida individual', 'vida'],
    nomes: ['vida individual', 'vida em grupo'],
  },
  residencial: {
    rotulo: 'residencial',
    palavras: ['residencial', 'residencia', 'casa', 'apartamento', 'apto', 'imovel'],
    nomes: ['residencial'],
  },
  condominio: { rotulo: 'condomínio', palavras: ['condominio'], nomes: ['condominio'] },
  empresarial: {
    rotulo: 'empresarial',
    palavras: ['empresarial', 'empresa', 'loja', 'galpao', 'patrimonial'],
    nomes: ['empresarial'],
  },
  garantia: {
    rotulo: 'garantia',
    palavras: ['seguro garantia', 'garantia'],
    nomes: ['seguro garantia', 'garantia aduaneira'],
  },
  fianca: { rotulo: 'fiança locatícia', palavras: ['fianca', 'aluguel'], nomes: ['fianca'] },
  rc_geral: {
    rotulo: 'RC geral',
    palavras: ['rc geral', 'responsabilidade civil', 'rc'],
    nomes: ['rc geral'],
  },
  riscos_diversos: {
    rotulo: 'riscos diversos',
    palavras: ['riscos diversos', 'equipamentos', 'equipamento'],
    nomes: ['riscos diversos'],
  },
  viagem: { rotulo: 'viagem', palavras: ['viagem', 'viagens'], nomes: ['viagem'] },
  saude: { rotulo: 'saúde', palavras: ['saude', 'plano de saude'], nomes: ['saude'] },
  odonto: { rotulo: 'odonto', palavras: ['odonto', 'odontologico', 'dental'], nomes: ['odonto'] },
  previdencia: {
    rotulo: 'previdência',
    palavras: ['previdencia', 'pgbl', 'vgbl'],
    nomes: ['previdencia'],
  },
  prestamista: { rotulo: 'prestamista', palavras: ['prestamista'], nomes: ['prestamista'] },
}

/** O nome do ramo da apólice (do cadastro) é um dos ramos pedidos? */
export function ramoCorresponde(chave: string | null, nomeRamo: string) {
  if (!chave) return true
  const r = RAMOS[chave]
  if (!r) return true
  const n = simplificar(nomeRamo)
  return r.nomes.some((p) => n === p || n.startsWith(`${p} `))
}

// ------------------------------------------------------------------------------------
// Entender o pedido
// ------------------------------------------------------------------------------------

const DOCUMENTOS: [RegExp, TipoDocumentoPedido][] = [
  [/\b(apolices?|apolice)\b/, 'apolice'],
  [/\b(boletos?|faturas? de pagamento|2a via|segunda via)\b/, 'boleto'],
  [/\bpropostas?\b/, 'proposta'],
  [/\bendossos?\b/, 'endosso'],
]

const PEDIR =
  /\b(envi\w*|mand\w*|passa|passe|passar|me da|me de|quero|queria|preciso|precisava|cade|cadê|tem|tens|baixa|baixar|baix\w*|abr[ae]|abrir|mostr\w*|pega|pegue|pegar|compartilh\w*|encaminh\w*|me arruma|arruma|consegue|pode|traz|traga|ver)\b/

const OUTRO_ASSUNTO =
  /\b(quando|quanto|quantos|quantas|qual|quais|vence|vencem|venceu|vencimento|renova\w*|sinistros?|cobertura\w*|franquias?|valor|valores|premio|comiss\w*|status|situacao|andamento|cancel\w*|telefone|0800|assistencia)\b/

const DOC_GENERICO = /\b(pdf|arquivo|documento|copia)\b/

/** Palavras que não fazem parte do nome do cliente. */
const RUIDO = new Set(
  (
    'me mim pra para por favor pf pfv o a os as um uma do da de dos das no na nos nas ao em e ' +
    'seguro seguros segurado segurada cliente apolice apolices boleto boletos proposta propostas ' +
    'endosso endossos pdf arquivo arquivos documento documentos copia atual atuais vigente vigentes ' +
    'nova novo ultima ultimo mais recente dele dela deles delas desse dessa deste desta aqui ai agora ' +
    'whats whatsapp zap email e-mail favor rapidinho urgente obrigado obrigada valeu ' +
    'segunda via 2a fatura faturas pagamento referente sobre parcela parcelas mes'
  ).split(' '),
)

function palavrasDoPedido(texto: string) {
  return texto.replace(PEDIR, ' ').split(' ').filter(Boolean)
}

/** Acha o ramo no texto e devolve a chave e o texto sem ele. */
function acharRamo(t: string): { chave: string | null; palavra: string | null; resto: string } {
  for (const [chave, r] of Object.entries(RAMOS)) {
    for (const p of r.palavras) {
      const re = new RegExp(`(^| )${p}( |$)`)
      if (re.test(t))
        return { chave, palavra: p, resto: t.replace(re, ' ').replace(/\s+/g, ' ').trim() }
    }
  }
  return { chave: null, palavra: null, resto: t }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Comando dos botões de escolha: "#doc apolice c=<id> r=auto" ou "#doc boleto a=<id>". */
export function comandoEscolha(p: {
  documento: TipoDocumentoPedido
  ramo?: string | null
  clienteId?: string
  apoliceId?: string
}) {
  return [
    '#doc',
    p.documento,
    p.clienteId ? `c=${p.clienteId}` : '',
    p.apoliceId ? `a=${p.apoliceId}` : '',
    p.ramo ? `r=${p.ramo}` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

function lerComandoEscolha(frase: string): PedidoDocumento | null {
  const partes = frase.trim().split(/\s+/)
  if (partes[0] !== '#doc') return null
  const documento = partes[1] as TipoDocumentoPedido
  if (!(documento in NOME_TIPO)) return null
  const pedido: PedidoDocumento = { documento, ramo: null, termo: '' }
  for (const p of partes.slice(2)) {
    const [k, v = ''] = p.split('=')
    if (k === 'c' && UUID.test(v)) pedido.clienteId = v
    if (k === 'a' && UUID.test(v)) pedido.apoliceId = v
    if (k === 'r' && v in RAMOS) pedido.ramo = v
  }
  return pedido.clienteId || pedido.apoliceId ? pedido : null
}

/**
 * Entende pedidos como "me envia a apólice do seguro auto do Marcos Afonso", "boleto da TRG",
 * "preciso da proposta do carro da Tabitha", "manda o seguro residencial do Carlos".
 * Devolve null quando a frase não é um pedido de documento (ou é só um número de apólice).
 */
export function interpretarPedidoDocumento(frase: string): PedidoDocumento | null {
  const escolha = lerComandoEscolha(frase)
  if (escolha) return escolha

  const t = simplificar(frase)
  if (!t) return null
  // Perguntas sobre a apólice (vencimento, sinistro, valores…) não são pedido de arquivo.
  if (OUTRO_ASSUNTO.test(t)) return null
  const temPedido = PEDIR.test(t)
  let documento: TipoDocumentoPedido | null = null
  for (const [re, tipo] of DOCUMENTOS) {
    if (re.test(t)) {
      documento = tipo
      break
    }
  }
  const { chave: ramo, palavra: palavraRamo, resto } = acharRamo(t)
  // "manda o seguro residencial do Carlos", "pdf do auto do Marcos": sem a palavra, é a apólice.
  if (!documento && temPedido && (DOC_GENERICO.test(t) || (/\bseguros?\b/.test(t) && ramo)))
    documento = 'apolice'
  if (!documento) return null
  // Sem verbo de pedido, só aceita a frase que começa pelo documento: "apólice do auto do Marcos"
  // (e não "apólice 123456", que é busca pelo número).
  if (
    !temPedido &&
    !/^(a |o |as |os )?(apolices?|boletos?|propostas?|endossos?|pdf)\b.*\b(do|da|dos|das|de)\b/.test(
      t,
    )
  )
    return null

  const palavras = palavrasDoPedido(resto)
  const nome = palavras.filter((p) => !RUIDO.has(p) && !/^\d{1,2}$/.test(p))
  // Nome curto demais ou só números: não é pedido de documento de um cliente.
  const termo = nome.join(' ').trim()
  if (termo.replace(/[^a-z]/g, '').length < 2) return null
  if (/^\d[\d ]*$/.test(termo)) return null
  return palavraRamo ? { documento, ramo, termo, palavraRamo } : { documento, ramo, termo }
}

// ------------------------------------------------------------------------------------
// Comparar nomes de clientes
// ------------------------------------------------------------------------------------

const SEM_PESO = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'ltda', 'me', 'eireli', 'sa', 's'])

export function palavrasDoTermo(termo: string) {
  return simplificar(termo)
    .split(' ')
    .filter((p) => p.length >= 2 && !SEM_PESO.has(p))
}

/**
 * Padrão para o "ilike" do banco que ignora acentos: a palavra mais longa do termo com as letras
 * que podem ter acento trocadas por "_" ("jose" → "j_s_"). O resultado é conferido depois.
 */
export function padraoSemAcento(termo: string) {
  const maior = [...palavrasDoTermo(termo)].sort((a, b) => b.length - a.length)[0]
  if (!maior) return null
  return maior.replace(/[aeiouc]/g, '_')
}

/**
 * Quanto o nome do cliente corresponde ao termo: 2 = todas as palavras como início de palavra,
 * 1 = todas aparecem em algum lugar, 0 = não corresponde.
 */
export function nivelNome(termo: string, ...nomes: (string | null | undefined)[]) {
  const palavras = palavrasDoTermo(termo)
  if (!palavras.length) return 0
  let melhor = 0
  for (const nome of nomes) {
    if (!nome) continue
    const n = simplificar(nome)
    const doNome = n.split(' ')
    if (palavras.every((p) => doNome.some((w) => w.startsWith(p)))) return 2
    if (palavras.every((p) => n.includes(p))) melhor = 1
  }
  return melhor
}

// ------------------------------------------------------------------------------------
// Apólice atual
// ------------------------------------------------------------------------------------

export type ApoliceCandidata = {
  id: string
  inicio_vigencia: string | null
  fim_vigencia: string | null
  temArquivo: boolean
}

/**
 * Apólices "atuais" entre as do ramo pedido: as vigentes hoje; se nenhuma está vigente, a de
 * vigência mais recente. Uma renovação ainda sem arquivo não esconde a vigente que tem arquivo.
 */
export function apolicesAtuais<T extends ApoliceCandidata>(lista: T[], hoje: string): T[] {
  if (lista.length <= 1) return lista
  const vigentes = lista.filter(
    (a) =>
      (!a.inicio_vigencia || a.inicio_vigencia <= hoje) &&
      (!a.fim_vigencia || a.fim_vigencia >= hoje),
  )
  if (vigentes.length) {
    // Duas vigentes em que uma é a renovação da outra começando já: fica a mais nova, a menos que
    // só a mais antiga tenha o arquivo.
    const comArquivo = vigentes.filter((a) => a.temArquivo)
    return comArquivo.length ? comArquivo : vigentes
  }
  const ordenadas = [...lista].sort((a, b) =>
    (b.fim_vigencia ?? '').localeCompare(a.fim_vigencia ?? ''),
  )
  const comArquivo = ordenadas.find((a) => a.temArquivo)
  return [comArquivo ?? ordenadas[0]!]
}
