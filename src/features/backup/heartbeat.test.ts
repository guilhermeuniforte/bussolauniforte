import { describe, expect, it } from 'vitest'
import { heartbeatSchema, paraLinha, tokenValido } from './heartbeat'

const valido = {
  origem: 'maquina_local',
  maquina: 'BUSSOLA-BACKUP',
  status: 'sucesso',
  iniciadoEm: '2026-12-02T05:30:00-03:00',
  concluidoEm: '2026-12-02T05:41:12-03:00',
  tamanhoBancoBytes: 1048576,
  arquivosStorage: 42,
}

describe('heartbeat de backup', () => {
  it('aceita um aviso válido e converte para a tabela', () => {
    const h = heartbeatSchema.parse(valido)
    expect(paraLinha(h)).toMatchObject({ origem: 'maquina_local', restauracao_testada: false })
  })

  it('recusa origem desconhecida e datas invertidas', () => {
    expect(heartbeatSchema.safeParse({ ...valido, origem: 'outra' }).success).toBe(false)
    expect(
      heartbeatSchema.safeParse({ ...valido, concluidoEm: '2026-12-02T05:00:00-03:00' }).success,
    ).toBe(false)
  })

  it('só aceita o token certo, no formato Bearer', () => {
    const token = 'a'.repeat(40)
    expect(tokenValido(`Bearer ${token}`, token)).toBe(true)
    expect(tokenValido(`Bearer ${'b'.repeat(40)}`, token)).toBe(false)
    expect(tokenValido(token, token)).toBe(false)
    expect(tokenValido(null, token)).toBe(false)
  })
})
