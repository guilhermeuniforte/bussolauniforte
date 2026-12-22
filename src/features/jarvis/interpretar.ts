import { interpretarPedidoDocumento, type PedidoDocumento } from './documentos'

/**
 * Jarvis no modo gratuito: entende comandos em português por regras (sem IA, sem custo).
 * Tudo aqui é puro (sem banco), para ser testado e usado no servidor e no navegador.
 */

export type Periodo = { de: string; ate: string; rotulo: string }

export type Intencao =
  | { tipo: 'resumo' }
  | { tipo: 'ajuda' }
  | { tipo: 'renovacoes'; periodo: Periodo }
  | { tipo: 'parcelas_atrasadas' }
  | { tipo: 'tarefas'; filtro: 'hoje' | 'atrasadas' | 'semana' | 'todas' }
  | { tipo: 'agenda'; periodo: Periodo }
  | { tipo: 'sinistros' }
  | { tipo: 'oportunidades' }
  | { tipo: 'comissao_mes' }
  | { tipo: 'metas' }
  | { tipo: 'telefones'; termo: string }
  | { tipo: 'divergencias' }
  | { tipo: 'buscar_cliente'; termo: string }
  | { tipo: 'buscar_apolice'; termo: string }
  | { tipo: 'criar_tarefa'; titulo: string; prazo: string | null; hora: string | null }
  | {
      tipo: 'criar_compromisso'
      titulo: string
      tipoCompromisso: 'reuniao' | 'visita' | 'ligacao' | 'evento'
      data: string | null
      hora: string | null
    }
  | { tipo: 'navegar'; href: string; rotulo: string }
  | { tipo: 'documento'; pedido: PedidoDocumento }
  | { tipo: 'desconhecido'; frase: string }

export type Atalho = { id: string; frase_normalizada: string; comando: string }

// ------------------------------------------------------------------------------------
// Texto
// ------------------------------------------------------------------------------------

/** Minúsculas e sem acento, mantendo a mesma posição de cada letra do original. */
function semAcentoMesmoTamanho(texto: string) {
  return [...texto]
    .map((c) => {
      const base = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      return base.length === 1 ? base : c.toLowerCase().slice(0, 1) || ' '
    })
    .join('')
}

/** Forma usada para comparar frases (atalhos, frases não entendidas). */
export function normalizar(texto: string) {
  return semAcentoMesmoTamanho(texto.normalize('NFC'))
    .replace(/[?!.,;:"'()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const primeiraMaiuscula = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t)

// ------------------------------------------------------------------------------------
// Datas (sempre em aaaa-mm-dd, no fuso de Brasília)
// ------------------------------------------------------------------------------------

export function hojeSP(base = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(base)
}

export function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

const diaDaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() // 0 = domingo
const fimDoMes = (iso: string) => {
  const [a, m] = iso.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10)
}

const DIAS: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
}

const MESES: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
}

type Achado<T> = { valor: T; inicio: number; fim: number }

function dataValida(a: number, m: number, d: number) {
  const dt = new Date(Date.UTC(a, m - 1, d))
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
    ? dt.toISOString().slice(0, 10)
    : null
}

/** Próxima data (a partir de hoje) com esse dia e mês; se já passou neste ano, no ano que vem. */
function proximaData(hoje: string, dia: number, mes: number, ano?: number) {
  const [a] = hoje.split('-').map(Number) as [number]
  if (ano) return dataValida(ano < 100 ? 2000 + ano : ano, mes, dia)
  const neste = dataValida(a, mes, dia)
  if (neste && neste >= hoje) return neste
  return dataValida(a + 1, mes, dia)
}

/** Acha uma data na frase normalizada (hoje, amanhã, sexta, dia 15, 15/12, 15 de dezembro, em 3 dias). */
export function acharData(n: string, hoje: string): Achado<string> | null {
  const testes: [RegExp, (m: RegExpExecArray) => string | null][] = [
    [/\bdepois de amanha\b/, () => somarDias(hoje, 2)],
    [/\bamanha\b/, () => somarDias(hoje, 1)],
    [/\bhoje\b/, () => hoje],
    [/\b(?:em|daqui a?|daqui)\s+(\d{1,3})\s+dias?\b/, (m) => somarDias(hoje, Number(m[1]))],
    [
      /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/,
      (m) => proximaData(hoje, Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined),
    ],
    [
      new RegExp(
        `\\b(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${Object.keys(MESES).join('|')})(?:\\s+de\\s+(\\d{4}))?\\b`,
      ),
      (m) => proximaData(hoje, Number(m[1]), MESES[m[2]!]!, m[3] ? Number(m[3]) : undefined),
    ],
    [
      /\bdia\s+(\d{1,2})\b/,
      (m) => {
        const [a, mes] = hoje.split('-').map(Number) as [number, number]
        const d = Number(m[1])
        const neste = dataValida(a, mes, d)
        if (neste && neste >= hoje) return neste
        return mes === 12 ? dataValida(a + 1, 1, d) : dataValida(a, mes + 1, d)
      },
    ],
    [
      new RegExp(
        `\\b(?:(?:na|no|nesta|neste|proxima|proximo)\\s+)?(${Object.keys(DIAS).join('|')})(?:-feira|\\s+feira)?(\\s+que\\s+vem)?\\b`,
      ),
      (m) => {
        const alvo = DIAS[m[1]!]!
        let dif = (alvo - diaDaSemana(hoje) + 7) % 7
        if (dif === 0) dif = 7
        if (m[2]) dif += dif < 7 ? 7 : 0
        return somarDias(hoje, dif)
      },
    ],
  ]
  for (const [re, f] of testes) {
    const m = re.exec(n)
    if (m) {
      const valor = f(m)
      if (valor) return { valor, inicio: m.index, fim: m.index + m[0].length }
    }
  }
  return null
}

/** Acha uma hora: "às 14h", "as 9", "14:30", "14h30", "9 da manhã", "3 da tarde". */
export function acharHora(n: string): Achado<string> | null {
  const re =
    /\b(?:as|a|para as|pras|ate as)?\s*(\d{1,2})(?:(?::|h)(\d{2})|h|\s*horas?)?(?:\s+da\s+(manha|tarde|noite))?\b/g
  for (let m = re.exec(n); m; m = re.exec(n)) {
    const temMarca = /h|:|horas?/.test(m[0]) || !!m[3] || /\bas\b/.test(m[0])
    if (!temMarca) continue
    let h = Number(m[1])
    const min = m[2] ? Number(m[2]) : 0
    if ((m[3] === 'tarde' || m[3] === 'noite') && h < 12) h += 12
    if (h > 23 || min > 59) continue
    return {
      valor: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      inicio: m.index,
      fim: m.index + m[0].length,
    }
  }
  return null
}

/** Período de uma consulta: hoje, amanhã, esta semana, próxima semana, este mês, próximos N dias. */
export function acharPeriodo(
  n: string,
  hoje: string,
  padrao: 'hoje' | '30dias' | 'semana',
): Periodo {
  const domingo = somarDias(hoje, (7 - diaDaSemana(hoje)) % 7)
  let m: RegExpExecArray | null
  if (/\bamanha\b/.test(n)) {
    const d = somarDias(hoje, 1)
    return { de: d, ate: d, rotulo: 'amanhã' }
  }
  if (/\bhoje\b/.test(n)) return { de: hoje, ate: hoje, rotulo: 'hoje' }
  if (/\b(proxima semana|semana que vem)\b/.test(n)) {
    const seg = somarDias(domingo, 1)
    return { de: seg, ate: somarDias(seg, 6), rotulo: 'na próxima semana' }
  }
  if (/\bsemana\b/.test(n)) return { de: hoje, ate: domingo, rotulo: 'esta semana' }
  if (/\b(proximo mes|mes que vem)\b/.test(n)) {
    const ini = somarDias(fimDoMes(hoje), 1)
    return { de: ini, ate: fimDoMes(ini), rotulo: 'no próximo mês' }
  }
  if (/\bmes\b/.test(n)) return { de: hoje, ate: fimDoMes(hoje), rotulo: 'este mês' }
  if ((m = /\b(?:proximos?\s+)?(\d{1,3})\s+dias\b/.exec(n))) {
    const dias = Math.min(365, Number(m[1]))
    return { de: hoje, ate: somarDias(hoje, dias), rotulo: `nos próximos ${dias} dias` }
  }
  const data = acharData(n, hoje)
  if (data)
    return {
      de: data.valor,
      ate: data.valor,
      rotulo: `em ${data.valor.split('-').reverse().join('/')}`,
    }
  if (padrao === 'hoje') return { de: hoje, ate: hoje, rotulo: 'hoje' }
  if (padrao === 'semana') return { de: hoje, ate: domingo, rotulo: 'esta semana' }
  return { de: hoje, ate: somarDias(hoje, 30), rotulo: 'nos próximos 30 dias' }
}

/** Tira trechos (data, hora) do texto original e arruma o que sobra. */
function tirarTrechos(original: string, trechos: (Achado<unknown> | null)[]) {
  let t = original
  for (const tr of trechos
    .filter((x): x is Achado<unknown> => !!x)
    .sort((a, b) => b.inicio - a.inicio)) {
    t = t.slice(0, tr.inicio) + ' ' + t.slice(tr.fim)
  }
  return t
    .replace(/\s+/g, ' ')
    .replace(/^(\s*(:|-)\s*)+/, '')
    .replace(/(\s+(para|pra|no|na|dia|em|as|às|a|de|ate|até|e))+\s*$/i, '')
    .replace(/[\s,.;:-]+$/, '')
    .trim()
}

// ------------------------------------------------------------------------------------
// Telas
// ------------------------------------------------------------------------------------

export const DESTINOS: { palavras: RegExp; href: string; rotulo: string }[] = [
  { palavras: /\bnov[oa] cliente\b/, href: '/clientes/novo', rotulo: 'Novo cliente' },
  { palavras: /\bnova apolice\b/, href: '/apolices/nova', rotulo: 'Nova apólice' },
  {
    palavras: /\bnov[oa] (cotacao|oportunidade|negocio)\b/,
    href: '/comercial/nova',
    rotulo: 'Nova oportunidade',
  },
  { palavras: /\bnovo sinistro\b/, href: '/sinistros/novo', rotulo: 'Novo sinistro' },
  {
    palavras: /\bnova (operacao|carta|consorcio|credito)\b/,
    href: '/credito/nova',
    rotulo: 'Novo consórcio',
  },
  {
    palavras: /\bnov[oa] (compromisso|reuniao|evento)\b/,
    href: '/agenda/novo',
    rotulo: 'Novo compromisso',
  },
  { palavras: /\bclientes?\b/, href: '/clientes', rotulo: 'Clientes' },
  { palavras: /\bapolices?\b/, href: '/apolices', rotulo: 'Apólices' },
  { palavras: /\brenovac/, href: '/renovacoes', rotulo: 'Renovações' },
  { palavras: /\bparcelas?\b/, href: '/financeiro/parcelas', rotulo: 'Parcelas' },
  {
    palavras: /\bconferencia\b/,
    href: '/financeiro/conferencia',
    rotulo: 'Conferência de comissões',
  },
  { palavras: /\bextrato\b/, href: '/financeiro/extrato', rotulo: 'Extrato do corretor' },
  { palavras: /\bcomiss/, href: '/financeiro/comissoes', rotulo: 'Comissões' },
  { palavras: /\bfinanceiro\b/, href: '/financeiro', rotulo: 'Financeiro' },
  {
    palavras: /\b(comercial|prospec|funil|oportunidades?|cotac)/,
    href: '/comercial',
    rotulo: 'Prospecções',
  },
  {
    palavras: /\b(credito|consorcio|financiamento)/,
    href: '/credito/consorcios',
    rotulo: 'Consórcios',
  },
  { palavras: /\btarefas?\b/, href: '/agenda', rotulo: 'Tarefas' },
  { palavras: /\bagenda\b/, href: '/agenda', rotulo: 'Agenda' },
  { palavras: /\bsinistros?\b/, href: '/sinistros', rotulo: 'Sinistros' },
  { palavras: /\bmetas?\b/, href: '/metas', rotulo: 'Metas' },
  { palavras: /\b(modo tv|tv)\b/, href: '/tv', rotulo: 'Modo TV' },
  { palavras: /\brelatorios?\b/, href: '/relatorios', rotulo: 'Relatórios' },
  { palavras: /\bnotificac/, href: '/notificacoes', rotulo: 'Notificações' },
  { palavras: /\b(integrac|outlook)/, href: '/configuracoes/integracoes', rotulo: 'Integrações' },
  {
    palavras: /\b(importa|planilha)/,
    href: '/configuracoes/importacao',
    rotulo: 'Importar planilha',
  },
  {
    palavras: /\b(treinar|ensinar|atalhos?)\b/,
    href: '/jarvis/treinar',
    rotulo: 'Treinar o Jarvis',
  },
  { palavras: /\bperfil\b/, href: '/perfil', rotulo: 'Meu perfil' },
  { palavras: /\bcadastros?\b/, href: '/cadastros', rotulo: 'Cadastros' },
  { palavras: /\bconfigurac/, href: '/configuracoes', rotulo: 'Configurações' },
  { palavras: /\b(inicio|painel|dashboard)\b/, href: '/', rotulo: 'Início' },
]

const acharDestino = (n: string) => DESTINOS.find((d) => d.palavras.test(n))

// ------------------------------------------------------------------------------------
// Interpretação
// ------------------------------------------------------------------------------------

/** As palavras do original a partir da k-ésima (para recortar o termo de busca com acentos). */
function palavrasDepois(original: string, k: number) {
  return original
    .split(' ')
    .slice(k)
    .join(' ')
    .replace(/^[\s"'(]+|[\s?!.,;:"')]+$/g, '')
}
const contarPalavras = (t: string) => (t.trim() ? t.trim().split(' ').length : 0)

const CPF_CNPJ = /^[\d.\-/\s]{11,18}$/
const PLACA = /\b[a-z]{3}-?\d[a-z0-9]\d{2}\b/

/** Troca a frase pelo comando de um atalho ensinado (um nível só, para não entrar em laço). */
export function aplicarAtalho(frase: string, atalhos: Atalho[]) {
  const n = normalizar(frase)
  const a = atalhos.find((x) => x.frase_normalizada === n)
  return a ? { frase: a.comando, atalho: a } : { frase, atalho: null }
}

export function interpretar(fraseOriginal: string, hoje = hojeSP()): Intencao {
  const original = fraseOriginal.normalize('NFC').replace(/\s+/g, ' ').trim()
  // Mesma posição de letra no original e no normalizado (para recortar títulos sem perder acentos).
  const n = semAcentoMesmoTamanho(original)
  const limpo = normalizar(original)
  if (!limpo) return { tipo: 'ajuda' }

  if (
    /^(ajuda|help|socorro|comandos|o que (voce )?(sabe|faz|entende)|como (te )?uso)\b/.test(limpo)
  )
    return { tipo: 'ajuda' }
  if (
    /^(bom dia|boa tarde|boa noite|oi|ola|e ai|resumo|meu dia|como (esta|ta) (o )?meu dia)\b/.test(
      limpo,
    )
  )
    return { tipo: 'resumo' }

  // Documentos da apólice (Módulo 48): "me envia a apólice do auto do Marcos Afonso".
  if (!/^(criar|crie|cria|marcar|marque|agendar|agende|lembre|lembrar|me lembre)\b/.test(limpo)) {
    const pedido = interpretarPedidoDocumento(original)
    if (pedido) return { tipo: 'documento', pedido }
  }

  // Criar tarefa / lembrete.
  let m =
    /^(?:criar|crie|cria|nova|novo|adicionar|adicione|anotar|anote|registrar|registre)\s+(?:uma\s+)?tarefas?\b\s*(?:[:-]|para|pra|de)?\s*/.exec(
      n,
    )
  if (!m) m = /^(?:me\s+lembre|lembre-me|lembre me|lembrete|lembrar)\s+(?:de\s+|que\s+)?/.exec(n)
  if (m) {
    const resto = original.slice(m[0].length)
    const rn = n.slice(m[0].length)
    const data = acharData(rn, hoje)
    const hora = acharHora(rn)
    const titulo = primeiraMaiuscula(tirarTrechos(resto, [data, hora]))
    return {
      tipo: 'criar_tarefa',
      titulo,
      prazo: data?.valor ?? (hora ? hoje : null),
      hora: hora?.valor ?? null,
    }
  }

  // Marcar compromisso.
  m =
    /^(?:marcar|marque|marca|agendar|agende|agenda|criar|crie|nova|novo)\s+(?:uma?\s+)?(reuniao|visita|ligacao|ligar|compromisso|evento)\b\s*/.exec(
      n,
    )
  if (m) {
    const palavra = m[1]!
    const tipoCompromisso =
      palavra === 'reuniao'
        ? 'reuniao'
        : palavra === 'visita'
          ? 'visita'
          : palavra.startsWith('liga')
            ? 'ligacao'
            : 'evento'
    const resto = original.slice(m[0].length)
    const rn = n.slice(m[0].length)
    const data = acharData(rn, hoje)
    const hora = acharHora(rn)
    const complemento = tirarTrechos(resto, [data, hora])
    const nome = { reuniao: 'Reunião', visita: 'Visita', ligacao: 'Ligação', evento: '' }[
      tipoCompromisso
    ]
    const titulo = nome
      ? `${nome}${complemento ? ` ${complemento}` : ''}`
      : primeiraMaiuscula(complemento) || 'Compromisso'
    return {
      tipo: 'criar_compromisso',
      titulo,
      tipoCompromisso,
      data: data?.valor ?? null,
      hora: hora?.valor ?? null,
    }
  }

  // Navegação.
  m =
    /^(?:abrir|abre|abra|ir para|ir pra|vai para|vai pra|va para|va pra|mostrar a tela|tela de|tela)\s+(?:a\s+|o\s+|as\s+|os\s+)?(.+)$/.exec(
      limpo,
    )
  if (m) {
    const destino = acharDestino(m[1]!)
    if (destino) return { tipo: 'navegar', href: destino.href, rotulo: destino.rotulo }
  }
  if (/^nov[oa]\s+\w+/.test(limpo)) {
    const destino = acharDestino(limpo)
    if (destino?.href.match(/\/(novo|nova)$/))
      return { tipo: 'navegar', href: destino.href, rotulo: destino.rotulo }
  }

  // Busca direta.
  m =
    /^(?:buscar|busca|busque|procurar|procura|procure|pesquisar|pesquisa|achar|acha|encontrar|encontre|localizar|mostrar|mostre|ver)\s+(?:o\s+|a\s+)?(cliente|segurado|apolice|placa)?\s*(.+)$/.exec(
      limpo,
    )
  if (
    m &&
    !/^(renovac|parcela|tarefa|agenda|compromisso|sinistro|oportunidade|meta|comiss)/.test(m[2]!)
  ) {
    const termo = palavrasDepois(original, contarPalavras(limpo) - contarPalavras(m[2]!))
    if (m[1] === 'apolice' || m[1] === 'placa' || PLACA.test(m[2]!))
      return { tipo: 'buscar_apolice', termo }
    return { tipo: 'buscar_cliente', termo }
  }
  m = /^(cliente|segurado|apolice|placa|cpf|cnpj)\s+(.+)$/.exec(limpo)
  if (m) {
    const termo = palavrasDepois(original, 1)
    return m[1] === 'apolice' || m[1] === 'placa'
      ? { tipo: 'buscar_apolice', termo }
      : { tipo: 'buscar_cliente', termo }
  }
  if (CPF_CNPJ.test(limpo) && limpo.replace(/\D/g, '').length >= 11)
    return { tipo: 'buscar_cliente', termo: limpo }
  if (PLACA.test(limpo) && limpo.replace(/[^a-z0-9]/g, '').length === 7)
    return { tipo: 'buscar_apolice', termo: limpo }

  // Faturas fora do padrão (Módulo 34): "tem fatura fora do padrão?", "divergências de faturamento".
  if (
    /\b(fora do padrao|divergen\w*|discrepan\w*)\b/.test(limpo) &&
    /fatur|averba|\bdivergen/.test(limpo)
  ) {
    return { tipo: 'divergencias' }
  }

  // Telefones úteis (Módulo 31): "0800 da Porto", "telefone de sinistro de carga", "assistência 24h".
  if (
    /\b(0800|telefones?|fones?|numeros? de (assistencia|sinistro|atendimento)|assistencia 24|guincho|contato d[aoe]s?)\b/.test(
      limpo,
    ) &&
    !/^(criar|crie|cria|marcar|marque|agendar|agende|ligar|ligue)\b/.test(limpo)
  ) {
    const termo = limpo
      .replace(
        /\b(qual|quais|e|o|a|os|as|me|passa|passe|manda|mande|da|do|de|das|dos|para|pra|um|uma|numero|numeros|telefone|telefones|fone|fones|contato|contatos|24h|24|horas|0800|atendimento|assistencia)\b/g,
        ' ',
      )
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    return { tipo: 'telefones', termo }
  }

  // Consultas.
  if (/\brenova(cao|coes|r|ndo)?\b|\bvencimentos?\b|\bvencem\b/.test(limpo))
    return { tipo: 'renovacoes', periodo: acharPeriodo(limpo, hoje, '30dias') }
  if (/\bparcelas?\b|\binadimpl|\bem atraso\b|\batrasad/.test(limpo) && !/\btarefa/.test(limpo))
    return { tipo: 'parcelas_atrasadas' }
  if (
    /\btarefas?\b|\bpendencias?\b|\bafazeres\b|\bo que (eu )?tenho (que|pra|para) fazer\b/.test(
      limpo,
    )
  ) {
    const filtro = /\batrasad|vencid/.test(limpo)
      ? 'atrasadas'
      : /\bsemana\b/.test(limpo)
        ? 'semana'
        : /\b(todas|abertas)\b/.test(limpo)
          ? 'todas'
          : 'hoje'
    return { tipo: 'tarefas', filtro }
  }
  if (/\b(agenda|compromissos?|reunioes|reuniao|visitas?|eventos?)\b/.test(limpo))
    return { tipo: 'agenda', periodo: acharPeriodo(limpo, hoje, 'hoje') }
  if (/\bsinistros?\b/.test(limpo)) return { tipo: 'sinistros' }
  if (/\b(oportunidades?|funil|cotacoes|cotacao|negocios?|propostas?)\b/.test(limpo))
    return { tipo: 'oportunidades' }
  if (/\bcomiss|\bquanto (eu )?(ganhei|recebi|vou receber)\b/.test(limpo))
    return { tipo: 'comissao_mes' }
  if (/\bmetas?\b/.test(limpo)) return { tipo: 'metas' }

  const destino = acharDestino(limpo)
  if (destino && limpo.split(' ').length <= 2)
    return { tipo: 'navegar', href: destino.href, rotulo: destino.rotulo }

  return { tipo: 'desconhecido', frase: original }
}

/** Exemplos mostrados na ajuda e como sugestões. */
export const EXEMPLOS = [
  'Bom dia',
  'Renovações desta semana',
  'Parcelas atrasadas',
  'Minhas tarefas de hoje',
  'Agenda de amanhã',
  'Buscar cliente Transportes Silva',
  'Apólice 123456',
  'Me envia a apólice do auto do Marcos Afonso',
  'Criar tarefa ligar para o João amanhã às 10h',
  'Marcar reunião com a Uniforte sexta às 15h',
  'Como estão minhas metas',
  'Sinistros em andamento',
  'Qual o 0800 da Porto?',
  'Abrir financeiro',
]

// ------------------------------------------------------------------------------------
// Com a IA ligada (Módulo 15.2): comando curto e direto vai pelas regras (sem custo); pergunta
// sobre algo específico vai para a IA, mesmo que tenha uma palavra de comando ("o sinistro da TRG").
// ------------------------------------------------------------------------------------

const MARCAS_DE_PERGUNTA =
  /\b(o que|oque|qual|quais|quem|como|quando|onde|por que|porque|quanto|quantos|quantas|sobre|me fal[ae]|fale|falar|resum[aeo]|resumir|explic[ae]|detalh[ea]|tudo d[aoe]|situacao d[aoe]|andamento d[aoe]|status d[aoe]|compar[ae]|analis[ae]|existe|tem algum|tem alguma)\b/

/** Comandos que as regras resolvem bem e de graça; o resto (com a IA ligada) vai para a IA. */
export function deveUsarIA(frase: string, intencao: Intencao): boolean {
  const n = normalizar(frase).toLowerCase()
  if (!n) return false
  if (intencao.tipo === 'desconhecido') return true
  if (intencao.tipo === 'ajuda') return false
  // Telefones: as regras acham pela seguradora/descrição, sem custo.
  if (intencao.tipo === 'telefones') return false
  if (intencao.tipo === 'divergencias') return false
  // Documento da apólice: as regras acham o cliente, a apólice e o arquivo, sem custo.
  if (intencao.tipo === 'documento') return false
  if (frase.includes('?') || MARCAS_DE_PERGUNTA.test(n)) return true
  // Tarefa/compromisso/abrir tela: as regras já extraem título, data e hora.
  if (['criar_tarefa', 'criar_compromisso', 'navegar'].includes(intencao.tipo)) return false
  // Comando de lista curto ("sinistros abertos", "renovações do mês"): regras.
  return n.split(' ').length > 6
}
