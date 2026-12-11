// Em andamento (Módulo 26): abas, rótulos e textos do histórico. Funções puras, para testar.

export const TIPOS_ANDAMENTO = ['endosso', 'renovacao', 'cotacao', 'sinistro'] as const
export type TipoAndamento = (typeof TIPOS_ANDAMENTO)[number]

export const ABAS_ANDAMENTO = [...TIPOS_ANDAMENTO, 'a_vincular'] as const
export type AbaAndamento = (typeof ABAS_ANDAMENTO)[number]

export const ROTULO_TIPO: Record<TipoAndamento, string> = {
  endosso: 'Endosso',
  renovacao: 'Renovação',
  cotacao: 'Cotação',
  sinistro: 'Sinistro',
}

export const ROTULO_ABA: Record<AbaAndamento, string> = {
  endosso: 'Endossos',
  renovacao: 'Renovações',
  cotacao: 'Cotações',
  sinistro: 'Sinistros',
  a_vincular: 'A vincular',
}

export function lerAbaAndamento(v: string | undefined): AbaAndamento {
  return (ABAS_ANDAMENTO as readonly string[]).includes(v ?? '') ? (v as AbaAndamento) : 'endosso'
}

export function lerSituacaoAndamento(v: string | undefined): 'aberto' | 'encerrado' {
  return v === 'encerrado' ? 'encerrado' : 'aberto'
}

export type MovimentoBase = {
  tipo: string
  pessoa: string | null
  usuario_id: string | null
  resumo: string
}

const primeiroNome = (nome: string | undefined) => (nome ?? '').split(' ')[0] || undefined

/**
 * Quem participou do movimento, para a linha do tempo:
 * recebido → "De fulano@x · caixa de Guilherme"; enviado → "Guilherme → Para: Fulano";
 * anotação ou mudança → nome de quem fez.
 */
export function autorDoMovimento(m: MovimentoBase, nomes: Record<string, string>): string {
  const usuario = m.usuario_id ? primeiroNome(nomes[m.usuario_id]) : undefined
  if (m.tipo === 'recebido') {
    return [m.pessoa ? `De ${m.pessoa}` : null, usuario ? `caixa de ${usuario}` : null]
      .filter(Boolean)
      .join(' · ')
  }
  if (m.tipo === 'enviado') {
    return [usuario ?? 'Equipe', m.pessoa].filter(Boolean).join(' → ')
  }
  return usuario ?? m.pessoa ?? 'Sistema'
}

/** Tom do ponto na linha do tempo: anotações em destaque. */
export function tomDoMovimento(tipo: string): 'padrao' | 'destaque' {
  return tipo === 'nota' || tipo === 'situacao' ? 'destaque' : 'padrao'
}

/** Há quanto tempo, curto: "hoje", "ontem", "há 5 dias". */
export function haQuanto(iso: string, agora = new Date()): string {
  const dia = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
  const ms =
    new Date(`${dia(agora)}T12:00:00Z`).getTime() -
    new Date(`${dia(new Date(iso))}T12:00:00Z`).getTime()
  const dias = Math.round(ms / 86_400_000)
  if (dias <= 0) return 'hoje'
  if (dias === 1) return 'ontem'
  return `há ${dias} dias`
}

export type CasoResumo = {
  tipo: string
  titulo: string
  cliente_nome: string | null
  ramo: string | null
  numero_apolice: string | null
  numero_sinistro: string | null
}

/**
 * Cabeçalho do bloco de cada caso: "Sinistro 123 — Cliente Y", "Endosso RCTR-C 5500… — Cliente Y".
 * Sem número, usa o assunto; sem cliente, avisa que falta vincular.
 */
export function tituloBloco(c: CasoResumo): { titulo: string; cliente: string } {
  const tipo = ROTULO_TIPO[c.tipo as TipoAndamento] ?? 'Caso'
  const apolice = [c.ramo, c.numero_apolice].filter(Boolean).join(' ')
  const ref = c.tipo === 'sinistro' && c.numero_sinistro ? c.numero_sinistro : apolice || c.titulo
  return { titulo: `${tipo} ${ref}`.trim(), cliente: c.cliente_nome ?? 'Cliente não vinculado' }
}

// ---------------------------------------------------------------- Lista (Módulo 29C)

export type StatusCaso = { rotulo: string; tom: 'neutro' | 'atencao' | 'ok' | 'destaque' }

/**
 * Status pelo último movimento: e-mail nosso por último → aguardando o cliente ou a seguradora;
 * resposta deles (ou anotação) por último → a bola está com a equipe.
 */
export function statusDoCaso(situacao: string, ultimoTipo: string | null | undefined): StatusCaso {
  if (situacao === 'encerrado') return { rotulo: 'Encerrado', tom: 'ok' }
  if (ultimoTipo === 'enviado') return { rotulo: 'Aguard. retorno', tom: 'atencao' }
  if (!ultimoTipo) return { rotulo: 'Novo', tom: 'neutro' }
  return { rotulo: 'Em andamento', tom: 'destaque' }
}

/**
 * Quem pediu/cuida: quem enviou o primeiro e-mail; se o caso começou por um e-mail recebido, a
 * caixa que recebeu; senão, quem anotou primeiro.
 */
export function solicitanteDoCaso(
  movimentosDoMaisNovo: { tipo: string; usuario_id: string | null }[],
  nomes: Record<string, string>,
): string | null {
  const doMaisVelho = [...movimentosDoMaisNovo].reverse()
  const quem =
    doMaisVelho.find((m) => m.tipo === 'enviado' && m.usuario_id) ??
    doMaisVelho.find((m) => m.usuario_id)
  return quem?.usuario_id ? (primeiroNome(nomes[quem.usuario_id]) ?? null) : null
}
