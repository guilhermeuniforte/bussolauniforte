/**
 * Conversão entre compromissos da Bússola e eventos do Outlook (Microsoft Graph).
 * Datas: a Bússola guarda timestamptz; o Graph recebe e devolve em UTC (Prefer: outlook.timezone="UTC").
 * Dia inteiro: na Bússola vai de 00:00 a 23:59 (Brasília); no Outlook, de 00:00 do dia ao 00:00 do dia
 * seguinte ao último (fim exclusivo).
 */

export type CompromissoSinc = {
  id: string
  titulo: string
  descricao: string | null
  pauta?: string | null
  tipo: string
  privado: boolean
  inicio: string
  fim: string
  dia_inteiro: boolean
  local: string | null
  link: string | null
  lembrete_minutos: number | null
  cancelado: boolean
  id_externo: string | null
}

export type DataGraph = { dateTime: string; timeZone: string }

export type EventoGraph = {
  id: string
  '@removed'?: { reason: string }
  subject?: string | null
  bodyPreview?: string | null
  start?: DataGraph
  end?: DataGraph
  isAllDay?: boolean
  isCancelled?: boolean
  sensitivity?: string
  location?: { displayName?: string | null } | null
  onlineMeeting?: { joinUrl?: string | null } | null
  attendees?: unknown[]
  lastModifiedDateTime?: string
  type?: string
  seriesMasterId?: string | null
  isReminderOn?: boolean
  reminderMinutesBeforeStart?: number
}

export type EventoAplicar = {
  id_externo: string
  removido?: boolean
  titulo?: string
  descricao?: string | null
  local?: string | null
  link?: string | null
  inicio?: string
  fim?: string
  dia_inteiro?: boolean
  privado?: boolean
  tipo?: string
  cancelado?: boolean
  lembrete_minutos?: number | null
  modificado_em?: string | null
}

const FUSO = '-03:00'

/** Data (aaaa-mm-dd) em Brasília de um instante. */
export function dataSP(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso))
}

function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** ISO em UTC sem o "Z" (formato que o Graph espera com timeZone "UTC"). */
const utcGraph = (iso: string) => new Date(iso).toISOString().slice(0, 19)

const cortar = (t: string | null | undefined, max: number) => {
  const v = (t ?? '').trim()
  return v ? v.slice(0, max) : null
}

/** Corpo do evento para criar/alterar no Outlook. */
export function paraEventoGraph(c: CompromissoSinc) {
  const texto = [c.descricao, c.pauta ? `Pauta:\n${c.pauta}` : null, c.link]
    .filter(Boolean)
    .join('\n\n')
  const datas = c.dia_inteiro
    ? {
        start: { dateTime: `${dataSP(c.inicio)}T00:00:00`, timeZone: 'UTC' },
        end: { dateTime: `${somarDias(dataSP(c.fim), 1)}T00:00:00`, timeZone: 'UTC' },
        isAllDay: true,
      }
    : {
        start: { dateTime: utcGraph(c.inicio), timeZone: 'UTC' },
        end: { dateTime: utcGraph(c.fim), timeZone: 'UTC' },
        isAllDay: false,
      }
  return {
    subject: c.titulo,
    body: { contentType: 'text', content: texto },
    ...datas,
    location: { displayName: c.local ?? '' },
    // Privado/pessoal: os colegas veem só "Ocupado" no Outlook.
    sensitivity: c.privado ? 'private' : 'normal',
    showAs: 'busy',
    isReminderOn: c.lembrete_minutos !== null,
    ...(c.lembrete_minutos !== null ? { reminderMinutesBeforeStart: c.lembrete_minutos } : {}),
  }
}

/** Converte "2026-12-07T13:00:00.0000000" (UTC) em ISO com Z. */
function deGraphUtc(d: DataGraph) {
  const base = d.dateTime.replace(/\.\d+$/, '').slice(0, 19)
  return `${base}Z`
}

/** Campos que o delta pode deixar de fora nas ocorrências de uma série (reunião semanal etc.). */
export const CAMPOS_DA_SERIE = [
  'subject',
  'bodyPreview',
  'location',
  'sensitivity',
  'onlineMeeting',
  'attendees',
  'isReminderOn',
  'reminderMinutesBeforeStart',
] as const

/**
 * O delta do calendário devolve as ocorrências de eventos recorrentes só com id e datas, sem o
 * assunto. Nesses casos é preciso buscar o evento (ou a série) para completar. Devolve o id a
 * buscar, ou null quando o evento já veio completo.
 */
export function idParaCompletar(e: EventoGraph): string | null {
  if (e['@removed'] || !e.start || !e.end) return null
  if (e.subject !== undefined) return null
  return e.seriesMasterId || e.id
}

/** Junta ao evento os campos que faltaram, vindos da série; o que veio no evento prevalece. */
export function completarComSerie(e: EventoGraph, serie: Partial<EventoGraph> | null): EventoGraph {
  if (!serie) return e
  const completo: EventoGraph = { ...e }
  for (const campo of CAMPOS_DA_SERIE) {
    if (completo[campo] === undefined && serie[campo] !== undefined) {
      ;(completo as Record<string, unknown>)[campo] = serie[campo]
    }
  }
  return completo
}

/**
 * Lembrete do Outlook (minutos antes). Sem a informação no evento, não mexe no lembrete da
 * Bússola; lembrete desligado no Outlook = sem lembrete.
 */
export function lembreteDoEvento(e: EventoGraph): { lembrete_minutos?: number | null } {
  if (e.isReminderOn === undefined) return {}
  if (!e.isReminderOn) return { lembrete_minutos: null }
  const min = Math.round(Number(e.reminderMinutesBeforeStart ?? 15))
  return { lembrete_minutos: Number.isFinite(min) ? Math.min(Math.max(min, 0), 10080) : 15 }
}

/** Evento do Outlook → dados para aplicar na Bússola. */
export function deEventoGraph(e: EventoGraph): EventoAplicar {
  if (e['@removed'] || !e.start || !e.end) return { id_externo: e.id, removido: true }
  let inicio: string
  let fim: string
  if (e.isAllDay) {
    const di = e.start.dateTime.slice(0, 10)
    const dfExclusivo = e.end.dateTime.slice(0, 10)
    const df = dfExclusivo > di ? somarDias(dfExclusivo, -1) : di
    inicio = new Date(`${di}T00:00:00${FUSO}`).toISOString()
    fim = new Date(`${df}T23:59:00${FUSO}`).toISOString()
  } else {
    inicio = deGraphUtc(e.start)
    fim = deGraphUtc(e.end)
    if (fim < inicio) fim = inicio
  }
  const privado = e.sensitivity === 'private' || e.sensitivity === 'confidential'
  const temReuniao = !!e.onlineMeeting?.joinUrl || (e.attendees?.length ?? 0) > 0
  return {
    id_externo: e.id,
    titulo: cortar(e.subject, 200) ?? '(sem assunto)',
    descricao: cortar(e.bodyPreview, 3000),
    local: cortar(e.location?.displayName, 300),
    link: cortar(e.onlineMeeting?.joinUrl, 500),
    inicio,
    fim,
    dia_inteiro: !!e.isAllDay,
    privado,
    tipo: temReuniao ? 'reuniao' : 'evento',
    cancelado: !!e.isCancelled,
    ...lembreteDoEvento(e),
    modificado_em: e.lastModifiedDateTime ?? null,
  }
}

/** Janela de eventos acompanhada: 30 dias para trás e 1 ano para frente; renova quando faltam < 300 dias. */
export function janelaSincronizacao(
  hoje: string,
  atual?: { inicio: string | null; fim: string | null },
) {
  if (atual?.inicio && atual.fim && atual.fim >= somarDias(hoje, 300)) {
    return { inicio: atual.inicio, fim: atual.fim, nova: false }
  }
  return { inicio: somarDias(hoje, -30), fim: somarDias(hoje, 365), nova: true }
}
