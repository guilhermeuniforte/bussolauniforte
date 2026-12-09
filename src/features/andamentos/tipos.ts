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
