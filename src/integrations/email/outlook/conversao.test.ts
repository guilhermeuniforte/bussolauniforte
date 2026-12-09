import { describe, expect, it } from 'vitest'
import {
  completarComSerie,
  deEventoGraph,
  idParaCompletar,
  lembreteDoEvento,
  janelaSincronizacao,
  paraEventoGraph,
  type CompromissoSinc,
} from './conversao'

const base: CompromissoSinc = {
  id: 'c1',
  titulo: 'Visita ao cliente',
  descricao: 'Levar proposta',
  pauta: null,
  tipo: 'visita',
  privado: false,
  inicio: '2026-12-08T09:00:00-03:00',
  fim: '2026-12-08T10:30:00-03:00',
  dia_inteiro: false,
  local: 'Rua A, 10',
  link: null,
  lembrete_minutos: 30,
  cancelado: false,
  id_externo: null,
}

describe('paraEventoGraph', () => {
  it('envia horário em UTC e o lembrete', () => {
    const e = paraEventoGraph(base)
    expect(e.start).toEqual({ dateTime: '2026-12-08T12:00:00', timeZone: 'UTC' })
    expect(e.end).toEqual({ dateTime: '2026-12-08T13:30:00', timeZone: 'UTC' })
    expect(e).toMatchObject({
      isAllDay: false,
      sensitivity: 'normal',
      reminderMinutesBeforeStart: 30,
    })
  })
  it('compromisso particular vai como privado (os colegas veem "Ocupado")', () => {
    expect(paraEventoGraph({ ...base, tipo: 'pessoal', privado: true })).toMatchObject({
      sensitivity: 'private',
      showAs: 'busy',
    })
  })
  it('dia inteiro: de 00:00 do primeiro dia a 00:00 do dia seguinte ao último', () => {
    const e = paraEventoGraph({
      ...base,
      dia_inteiro: true,
      inicio: '2026-12-08T00:00:00-03:00',
      fim: '2026-12-09T23:59:00-03:00',
      lembrete_minutos: null,
    })
    expect(e.start.dateTime).toBe('2026-12-08T00:00:00')
    expect(e.end.dateTime).toBe('2026-12-10T00:00:00')
    expect(e.isAllDay).toBe(true)
    expect(e.isReminderOn).toBe(false)
  })
})

describe('deEventoGraph', () => {
  it('converte horário UTC do Outlook e marca reunião on-line', () => {
    const r = deEventoGraph({
      id: 'AAA',
      subject: 'Reunião Uniforte',
      start: { dateTime: '2026-12-08T17:00:00.0000000', timeZone: 'UTC' },
      end: { dateTime: '2026-12-08T18:00:00.0000000', timeZone: 'UTC' },
      onlineMeeting: { joinUrl: 'https://teams.microsoft.com/x' },
      sensitivity: 'normal',
      lastModifiedDateTime: '2026-12-07T10:00:00Z',
    })
    expect(r).toMatchObject({
      id_externo: 'AAA',
      inicio: '2026-12-08T17:00:00Z',
      fim: '2026-12-08T18:00:00Z',
      tipo: 'reuniao',
      privado: false,
      link: 'https://teams.microsoft.com/x',
    })
  })
  it('dia inteiro volta para 00:00–23:59 de Brasília', () => {
    const r = deEventoGraph({
      id: 'B',
      isAllDay: true,
      sensitivity: 'private',
      start: { dateTime: '2026-12-24T00:00:00.0000000', timeZone: 'UTC' },
      end: { dateTime: '2026-12-26T00:00:00.0000000', timeZone: 'UTC' },
    })
    expect(r.inicio).toBe('2026-12-24T03:00:00.000Z')
    expect(r.fim).toBe('2026-12-26T02:59:00.000Z')
    expect(r).toMatchObject({
      dia_inteiro: true,
      privado: true,
      titulo: '(sem assunto)',
      tipo: 'evento',
    })
  })
  it('evento apagado no Outlook', () => {
    expect(deEventoGraph({ id: 'C', '@removed': { reason: 'deleted' } })).toEqual({
      id_externo: 'C',
      removido: true,
    })
  })
})

describe('janelaSincronizacao', () => {
  it('cria janela de 30 dias atrás a 1 ano à frente e renova quando está acabando', () => {
    expect(janelaSincronizacao('2026-12-07')).toEqual({
      inicio: '2026-11-07',
      fim: '2027-12-07',
      nova: true,
    })
    expect(
      janelaSincronizacao('2026-12-07', { inicio: '2026-11-07', fim: '2027-12-07' }).nova,
    ).toBe(false)
    expect(
      janelaSincronizacao('2027-03-01', { inicio: '2026-11-07', fim: '2027-12-07' }).nova,
    ).toBe(true)
  })
})

describe('ocorrências de eventos recorrentes', () => {
  const ocorrencia = {
    id: 'oc1',
    type: 'occurrence',
    seriesMasterId: 'serie1',
    start: { dateTime: '2026-12-16T14:00:00.0000000', timeZone: 'UTC' },
    end: { dateTime: '2026-12-16T15:00:00.0000000', timeZone: 'UTC' },
  }

  it('ocorrência sem assunto pede a série', () => {
    expect(idParaCompletar(ocorrencia)).toBe('serie1')
    expect(idParaCompletar({ ...ocorrencia, seriesMasterId: undefined })).toBe('oc1')
  })

  it('evento que já veio com assunto (mesmo vazio) ou removido não busca nada', () => {
    expect(idParaCompletar({ ...ocorrencia, subject: 'Reunião semanal' })).toBeNull()
    expect(idParaCompletar({ ...ocorrencia, subject: '' })).toBeNull()
    expect(idParaCompletar({ id: 'x', '@removed': { reason: 'deleted' } })).toBeNull()
  })

  it('completa com o assunto da série e mantém as datas da ocorrência', () => {
    const e = completarComSerie(ocorrencia, {
      subject: 'Reunião de equipe',
      location: { displayName: 'Sala 1' },
      start: { dateTime: '2026-01-07T14:00:00', timeZone: 'UTC' },
    })
    const a = deEventoGraph(e)
    expect(a.titulo).toBe('Reunião de equipe')
    expect(a.local).toBe('Sala 1')
    expect(a.inicio).toBe('2026-12-16T14:00:00Z')
  })

  it('sem série encontrada continua como "(sem assunto)"', () => {
    expect(deEventoGraph(completarComSerie(ocorrencia, null)).titulo).toBe('(sem assunto)')
  })
})

describe('lembrete vindo do Outlook', () => {
  it('traz os minutos quando o lembrete está ligado', () => {
    expect(
      lembreteDoEvento({ id: 'a', isReminderOn: true, reminderMinutesBeforeStart: 30 }),
    ).toEqual({
      lembrete_minutos: 30,
    })
  })
  it('lembrete desligado vira sem lembrete; sem a informação, não mexe', () => {
    expect(lembreteDoEvento({ id: 'a', isReminderOn: false })).toEqual({ lembrete_minutos: null })
    expect(lembreteDoEvento({ id: 'a' })).toEqual({})
  })
  it('limita a uma semana', () => {
    expect(
      lembreteDoEvento({ id: 'a', isReminderOn: true, reminderMinutesBeforeStart: 99999 }),
    ).toEqual({ lembrete_minutos: 10080 })
  })
})
