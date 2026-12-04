import { describe, expect, it } from 'vitest'
import {
  emSilencio,
  inscricaoSchema,
  nomeAparelho,
  preferenciasSchema,
  quandoFoi,
} from './esquemas'

describe('notificações', () => {
  it('horário de silêncio atravessando a meia-noite', () => {
    expect(emSilencio('22:00', '20:00', '08:00')).toBe(true)
    expect(emSilencio('07:59', '20:00', '08:00')).toBe(true)
    expect(emSilencio('08:00', '20:00', '08:00')).toBe(false)
    expect(emSilencio('13:00', '12:00', '14:00')).toBe(true)
    expect(emSilencio('13:00', null, null)).toBe(false)
  })

  it('desligar um tipo grava a lista do que fica desligado', () => {
    const p = preferenciasSchema.parse({
      push_ativo: 'on',
      tipos_ligados: ['parcela', 'tarefa', 'cotacao', 'sinistro'],
      silencio_ativo: null,
      silencio_inicio: '20:00',
      silencio_fim: '08:00',
    })
    expect(p).toEqual({
      push_ativo: true,
      tipos_desligados: ['renovacao'],
      silencio_inicio: null,
      silencio_fim: null,
    })
  })

  it('silêncio ligado exige início e fim diferentes', () => {
    const base = { push_ativo: 'on', tipos_ligados: [], silencio_ativo: 'on' }
    expect(
      preferenciasSchema.safeParse({ ...base, silencio_inicio: '', silencio_fim: '08:00' }).success,
    ).toBe(false)
    expect(
      preferenciasSchema.safeParse({ ...base, silencio_inicio: '08:00', silencio_fim: '08:00' })
        .success,
    ).toBe(false)
    expect(
      preferenciasSchema.parse({ ...base, silencio_inicio: '20:00', silencio_fim: '08:00' }),
    ).toMatchObject({ push_ativo: true, silencio_inicio: '20:00', silencio_fim: '08:00' })
  })

  it('só aceita aparelho com endereço https', () => {
    const ok = {
      endpoint: 'https://fcm.googleapis.com/x',
      p256dh: 'B'.repeat(20),
      auth: 'a'.repeat(16),
    }
    expect(inscricaoSchema.safeParse(ok).success).toBe(true)
    expect(inscricaoSchema.safeParse({ ...ok, endpoint: 'http://x.com' }).success).toBe(false)
  })

  it('nomeia o aparelho e o tempo decorrido', () => {
    expect(
      nomeAparelho(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36',
      ),
    ).toBe('Android · Chrome')
    expect(
      nomeAparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'),
    ).toBe('iPhone/iPad · Safari')
    const agora = new Date('2026-12-04T12:00:00Z')
    expect(quandoFoi('2026-12-04T11:58:00Z', agora)).toBe('há 2 min')
    expect(quandoFoi('2026-12-04T09:00:00Z', agora)).toBe('há 3 h')
    expect(quandoFoi('2026-12-03T10:00:00Z', agora)).toBe('ontem')
  })
})
