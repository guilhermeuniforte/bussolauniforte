import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'
import { chaves, dataObrigatoria, dataOpcional, uuidOpcional } from '@/features/apolices/esquemas'

export const PRIORIDADES = {
  baixa: 'Baixa',
  normal: 'Normal',
  alta: 'Alta',
  urgente: 'Urgente',
} as const
export type Prioridade = keyof typeof PRIORIDADES
export const TOM_PRIORIDADE: Record<Prioridade, TomStatus> = {
  baixa: 'neutro',
  normal: 'neutro',
  alta: 'atencao',
  urgente: 'erro',
}

export const STATUS_TAREFA = {
  aberta: 'Aberta',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
} as const
export type StatusTarefa = keyof typeof STATUS_TAREFA

export const RECORRENCIAS = {
  nenhuma: 'Não repete',
  diaria: 'Todo dia',
  semanal: 'Toda semana',
  mensal: 'Todo mês',
  anual: 'Todo ano',
} as const

export const TIPOS_COMPROMISSO = {
  reuniao: 'Reunião',
  visita: 'Visita',
  ligacao: 'Ligação',
  evento: 'Evento',
  pessoal: 'Particular',
} as const
export type TipoCompromisso = keyof typeof TIPOS_COMPROMISSO
export const TOM_COMPROMISSO: Record<TipoCompromisso, TomStatus> = {
  reuniao: 'destaque',
  visita: 'ok',
  ligacao: 'neutro',
  evento: 'atencao',
  pessoal: 'neutro',
}

export const LEMBRETES = {
  '': 'Sem lembrete',
  '0': 'Na hora',
  '5': '5 minutos antes',
  '15': '15 minutos antes',
  '30': '30 minutos antes',
  '60': '1 hora antes',
  '120': '2 horas antes',
  '1440': '1 dia antes',
} as const

const vazio = (v: unknown) =>
  v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v
const textoOpcional = (max: number) =>
  z.preprocess(vazio, z.string().trim().max(max, `Máximo de ${max} caracteres.`).nullable())
const hora = z.preprocess(
  vazio,
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (hh:mm).')
    .nullable(),
)
const caixa = z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean())
const listaUuid = z.preprocess(
  (v) => (typeof v === 'string' ? (v ? JSON.parse(v) : []) : (v ?? [])),
  z.array(z.uuid()).max(30),
)

export const tarefaSchema = z
  .object({
    titulo: z.string().trim().min(2, 'Descreva a tarefa.').max(200),
    descricao: textoOpcional(3000),
    responsavel_id: z.uuid({ error: 'Escolha o responsável.' }),
    prazo: dataOpcional,
    hora,
    prioridade: z.enum(chaves(PRIORIDADES)),
    status: z.enum(chaves(STATUS_TAREFA)),
    cliente_id: uuidOpcional,
    apolice_id: uuidOpcional,
    oportunidade_id: uuidOpcional,
    operacao_id: uuidOpcional,
    compromisso_id: uuidOpcional,
    recorrencia: z.enum(chaves(RECORRENCIAS)),
    recorrencia_ate: dataOpcional,
    participantes: listaUuid,
  })
  .superRefine((d, ctx) => {
    if (d.recorrencia !== 'nenhuma' && !d.prazo)
      ctx.addIssue({
        code: 'custom',
        path: ['prazo'],
        message: 'Tarefa que repete precisa de prazo.',
      })
    if (d.hora && !d.prazo)
      ctx.addIssue({ code: 'custom', path: ['prazo'], message: 'Informe o dia.' })
    if (d.recorrencia_ate && d.prazo && d.recorrencia_ate < d.prazo)
      ctx.addIssue({
        code: 'custom',
        path: ['recorrencia_ate'],
        message: 'Antes do primeiro prazo.',
      })
  })
export type DadosTarefa = z.infer<typeof tarefaSchema>

export const compromissoSchema = z
  .object({
    titulo: z.string().trim().min(1, 'Dê um título.').max(200),
    tipo: z.enum(chaves(TIPOS_COMPROMISSO)),
    dono_id: z.uuid({ error: 'Escolha de quem é a agenda.' }),
    data: dataObrigatoria,
    hora_inicio: hora,
    hora_fim: hora,
    data_fim: dataOpcional,
    dia_inteiro: caixa,
    local: textoOpcional(300),
    link: textoOpcional(500),
    descricao: textoOpcional(3000),
    cliente_id: uuidOpcional,
    oportunidade_id: uuidOpcional,
    lembrete_minutos: z.preprocess(
      (v) => (vazio(v) === null ? null : Number(v)),
      z.number().int().min(0).max(10080).nullable(),
    ),
    participantes: listaUuid,
  })
  .superRefine((d, ctx) => {
    if (!d.dia_inteiro && !d.hora_inicio)
      ctx.addIssue({
        code: 'custom',
        path: ['hora_inicio'],
        message: 'Informe a hora (ou marque o dia inteiro).',
      })
    const { inicio, fim } = intervaloCompromisso(d)
    if (fim < inicio)
      ctx.addIssue({ code: 'custom', path: ['hora_fim'], message: 'O fim é antes do início.' })
  })
export type DadosCompromisso = z.infer<typeof compromissoSchema>

/** Brasília está em UTC-3 o ano todo (sem horário de verão desde 2019). */
const FUSO = '-03:00'

/** Início e fim em ISO (com o fuso de Brasília). Sem hora final: 1 hora depois. */
export function intervaloCompromisso(d: {
  data: string
  data_fim?: string | null
  hora_inicio: string | null
  hora_fim: string | null
  dia_inteiro: boolean
}) {
  const dataFim = d.data_fim || d.data
  if (d.dia_inteiro) {
    return { inicio: `${d.data}T00:00:00${FUSO}`, fim: `${dataFim}T23:59:00${FUSO}` }
  }
  const inicio = `${d.data}T${d.hora_inicio ?? '00:00'}:00${FUSO}`
  if (d.hora_fim) return { inicio, fim: `${dataFim}T${d.hora_fim}:00${FUSO}` }
  const fim = new Date(new Date(inicio).getTime() + 3_600_000)
  return { inicio, fim: fim.toISOString() }
}

// ------------------------------------------------------------------------------------
// Datas (sempre no fuso de São Paulo)
// ------------------------------------------------------------------------------------
export function hojeIso(base = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(base)
}

export function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** Segunda-feira da semana que contém a data. */
export function inicioDaSemana(iso: string) {
  const dia = new Date(`${iso}T12:00:00Z`).getUTCDay() // 0 = domingo
  return somarDias(iso, dia === 0 ? -6 : 1 - dia)
}

export function diasDaSemana(iso: string) {
  const seg = inicioDaSemana(iso)
  return Array.from({ length: 7 }, (_, i) => somarDias(seg, i))
}

/** Dia (aaaa-mm-dd) e hora (hh:mm) de um instante em Brasília. */
export function partesSP(instante: string | Date) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instante))
  const p = Object.fromEntries(f.map((x) => [x.type, x.value]))
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

/** Compromisso aparece em todos os dias que ele ocupa. */
export function diasOcupados(inicio: string, fim: string) {
  const a = partesSP(inicio).dia
  const b = partesSP(fim).dia
  const dias = [a]
  let d = a
  while (d < b && dias.length < 62) {
    d = somarDias(d, 1)
    dias.push(d)
  }
  return dias
}

export type GrupoTarefas =
  'atrasadas' | 'hoje' | 'amanha' | 'semana' | 'depois' | 'sem_prazo' | 'concluidas'
export const ROTULO_GRUPO: Record<GrupoTarefas, string> = {
  atrasadas: 'Atrasadas',
  hoje: 'Hoje',
  amanha: 'Amanhã',
  semana: 'Próximos 7 dias',
  depois: 'Mais adiante',
  sem_prazo: 'Sem prazo',
  concluidas: 'Concluídas',
}

export function grupoDaTarefa(
  t: { prazo: string | null; status: string },
  hoje: string,
): GrupoTarefas {
  if (t.status === 'concluida' || t.status === 'cancelada') return 'concluidas'
  if (!t.prazo) return 'sem_prazo'
  if (t.prazo < hoje) return 'atrasadas'
  if (t.prazo === hoje) return 'hoje'
  if (t.prazo === somarDias(hoje, 1)) return 'amanha'
  if (t.prazo <= somarDias(hoje, 7)) return 'semana'
  return 'depois'
}

const ORDEM_PRIORIDADE: Record<string, number> = { urgente: 0, alta: 1, normal: 2, baixa: 3 }

export function agruparTarefas<
  T extends { prazo: string | null; hora: string | null; status: string; prioridade: string },
>(lista: T[], hoje: string) {
  const grupos = new Map<GrupoTarefas, T[]>()
  for (const g of Object.keys(ROTULO_GRUPO) as GrupoTarefas[]) grupos.set(g, [])
  for (const t of lista) grupos.get(grupoDaTarefa(t, hoje))!.push(t)
  for (const [, l] of grupos)
    l.sort(
      (a, b) =>
        (a.prazo ?? '9999').localeCompare(b.prazo ?? '9999') ||
        (a.hora ?? '99').localeCompare(b.hora ?? '99') ||
        (ORDEM_PRIORIDADE[a.prioridade] ?? 9) - (ORDEM_PRIORIDADE[b.prioridade] ?? 9),
    )
  return grupos
}

/** Novo compromisso que começa mais de 30 dias atrás: quase sempre é o ano digitado errado. */
export function dataMuitoNoPassado(inicio: string, agora = new Date()) {
  return new Date(inicio).getTime() < agora.getTime() - 30 * 86_400_000
}

// ------------------------------------------------------------------------------------
// Visões da agenda: dia, semana e mês (D141)
// ------------------------------------------------------------------------------------
export const VISOES_AGENDA = { dia: 'Dia', semana: 'Semana', mes: 'Mês' } as const
export type VisaoAgenda = keyof typeof VISOES_AGENDA

export const NOMES_MES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

const dataValida = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T12:00:00Z`))

/** Lê visão e data da URL (aceita o antigo ?semana=). */
export function lerVisao(p: Record<string, string | string[] | undefined>, hoje: string) {
  const visao: VisaoAgenda = p.visao === 'dia' || p.visao === 'mes' ? p.visao : 'semana'
  const data = dataValida(p.data) ? p.data : dataValida(p.semana) ? p.semana : hoje
  return { visao, data }
}

/** Mesmo dia em outro mês/ano, ajustando o fim do mês (31/01 → 28/02). */
export function trocarMesAno(iso: string, ano: number, mes: number) {
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate() // mes 1–12
  const dia = Math.min(Number(iso.slice(8, 10)), ultimo)
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/** Dias mostrados na visão. No mês: semanas inteiras (segunda a domingo) que cobrem o mês. */
export function diasDaVisao(visao: VisaoAgenda, data: string) {
  if (visao === 'dia') return [data]
  if (visao === 'semana') return diasDaSemana(data)
  const primeiro = `${data.slice(0, 8)}01`
  const fimMes = trocarMesAno(
    `${data.slice(0, 8)}31`,
    Number(data.slice(0, 4)),
    Number(data.slice(5, 7)),
  )
  const ini = inicioDaSemana(primeiro)
  const dias: string[] = []
  for (let d = ini; d <= fimMes || dias.length % 7 !== 0; d = somarDias(d, 1)) dias.push(d)
  return dias
}

/** Data da página anterior/seguinte na visão. */
export function navegarVisao(visao: VisaoAgenda, data: string, passo: 1 | -1) {
  if (visao === 'dia') return somarDias(data, passo)
  if (visao === 'semana') return somarDias(data, 7 * passo)
  const ano = Number(data.slice(0, 4))
  const mes = Number(data.slice(5, 7)) + passo
  return trocarMesAno(data, mes < 1 ? ano - 1 : mes > 12 ? ano + 1 : ano, ((mes + 11) % 12) + 1)
}

/** Título do período: "09/12/2026", "07/12 a 13/12/2026" ou "Dezembro de 2026". */
export function tituloVisao(visao: VisaoAgenda, data: string) {
  const f = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  if (visao === 'dia') return `${f(data)}/${data.slice(0, 4)}`
  if (visao === 'mes') return `${NOMES_MES[Number(data.slice(5, 7)) - 1]} de ${data.slice(0, 4)}`
  const dias = diasDaSemana(data)
  return `${f(dias[0])} a ${f(dias[6])}/${dias[6].slice(0, 4)}`
}

// ------------------------------------------------------------------------------------
// Compromissos iguais (Módulo 29B): o mesmo evento chega do Outlook de cada pessoa. Mesmo título,
// início e fim viram um só, com todas as pessoas. Particular não se junta com nada.
// ------------------------------------------------------------------------------------

type BaseUnificar = {
  id: string
  titulo: string
  inicio: string
  fim: string
  dia_inteiro: boolean
  privado: boolean
  cancelado: boolean
  dono_id: string
  compromisso_participantes: { usuario_id: string }[]
}

export function chaveCompromisso(
  c: Pick<BaseUnificar, 'titulo' | 'inicio' | 'fim' | 'dia_inteiro'>,
) {
  const titulo = c.titulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  const t = (iso: string) => new Date(iso).toISOString().slice(0, 16)
  return `${titulo}|${t(c.inicio)}|${t(c.fim)}|${c.dia_inteiro ? 1 : 0}`
}

/**
 * Junta os compromissos iguais. Fica a cópia de quem está olhando (se houver), com `pessoas`
 * = todos os donos e participantes, sem repetir. Cancelado só fica cancelado se todas as cópias
 * estiverem.
 */
export function unificarCompromissos<T extends BaseUnificar>(
  itens: T[],
  usuarioId: string,
): (T & { pessoas: string[] })[] {
  const grupos = new Map<string, T[]>()
  const saida: (T & { pessoas: string[] })[] = []
  for (const c of itens) {
    if (c.privado) {
      saida.push({ ...c, pessoas: [c.dono_id] })
      continue
    }
    const k = chaveCompromisso(c)
    grupos.set(k, [...(grupos.get(k) ?? []), c])
  }
  for (const copias of grupos.values()) {
    const ativas = copias.filter((c) => !c.cancelado)
    const base =
      (ativas.length ? ativas : copias).find((c) => c.dono_id === usuarioId) ??
      (ativas[0] ?? copias[0])!
    const pessoas = [
      ...new Set(
        copias.flatMap((c) => [c.dono_id, ...c.compromisso_participantes.map((p) => p.usuario_id)]),
      ),
    ]
    saida.push({ ...base, cancelado: ativas.length === 0, pessoas })
  }
  return saida.sort((a, b) => a.inicio.localeCompare(b.inicio))
}
