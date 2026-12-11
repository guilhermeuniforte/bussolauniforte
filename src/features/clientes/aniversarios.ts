// Aniversariantes (Módulo 24): períodos da tela e textos. Funções puras, para testar.

export const ABAS_ANIVERSARIO = ['hoje', 'semana', 'mes', 'pessoas'] as const
export type AbaAniversario = (typeof ABAS_ANIVERSARIO)[number]

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** "aaaa-mm-dd" válido (de 1800 até hoje + 1 ano) ou null. */
export function dataIsoValida(v: string | null | undefined): string | null {
  const m = (v ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(a, mes - 1, d))
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== d)
    return null
  if (a < 1800 || a > new Date().getUTCFullYear() + 1) return null
  return `${m[1]}-${m[2]}-${m[3]}`
}

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

const doisDigitos = (n: number) => String(n).padStart(2, '0')

/** "aaaa-mm" válido ou o mês de `hoje`. */
export function lerMes(v: string | undefined, hoje: string): string {
  return v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : hoje.slice(0, 7)
}

export function lerAba(v: string | undefined): AbaAniversario {
  return (ABAS_ANIVERSARIO as readonly string[]).includes(v ?? '')
    ? (v as AbaAniversario)
    : 'semana'
}

export function navegarMes(mes: string, passo: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + passo, 1))
  return `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}`
}

export function tituloMes(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  return `${MESES[m - 1]} de ${a}`
}

/** Período consultado: hoje; próximos 7 dias (hoje incluído); ou o mês escolhido. */
export function periodoAniversarios(aba: AbaAniversario, hoje: string, mes: string) {
  if (aba === 'hoje') return { inicio: hoje, fim: hoje }
  if (aba === 'semana') return { inicio: hoje, fim: somarDias(hoje, 6) }
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
  return { inicio: `${mes}-01`, fim: `${mes}-${doisDigitos(ultimo)}` }
}

/** Pessoa: "Faz 45 anos de idade"; empresa: "Faz 12 anos de fundação" (e os casos de este ano). */
export function rotuloAnos(tipo: string, anos: number) {
  if (tipo === 'pj') {
    if (anos <= 0) return 'Fundada este ano'
    return `Faz ${anos} ${anos === 1 ? 'ano' : 'anos'} de fundação`
  }
  if (anos <= 0) return 'Nasceu este ano'
  return `Faz ${anos} ${anos === 1 ? 'ano' : 'anos'} de idade`
}

/** Selo que separa os dois casos na lista (Módulo 29A). */
export function tipoComemoracao(tipo: string): { rotulo: string; tom: 'destaque' | 'ok' } {
  return tipo === 'pj'
    ? { rotulo: 'Fundação', tom: 'destaque' }
    : { rotulo: 'Aniversário', tom: 'ok' }
}

/** Link do WhatsApp (Brasil) a partir do telefone; null se não parecer celular válido. */
export function linkWhatsApp(telefone: string | null | undefined, mensagem?: string) {
  const d = (telefone ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length < 10 || d.length > 11) return null
  const texto = mensagem ? `?text=${encodeURIComponent(mensagem)}` : ''
  return `https://wa.me/55${d}${texto}`
}

/** "segunda-feira, 14/12" a partir de "aaaa-mm-dd". */
export function rotuloDia(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`)
  const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(d)
  return `${semana}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

/** Para onde leva o nome na lista: o cliente (ou a empresa do contato/pessoa), se houver. */
export function linkAniversario(a: { origem: string; id: string; cliente_id: string | null }) {
  if (a.origem === 'cliente') return `/clientes/${a.id}`
  return a.cliente_id ? `/clientes/${a.cliente_id}` : null
}

/** Rótulo curto da origem: contato de cliente ou pessoa incluída à mão. */
export function rotuloOrigem(origem: string): string | null {
  if (origem === 'contato') return 'Contato de cliente'
  if (origem === 'pessoa') return 'Incluída à mão'
  return null
}
