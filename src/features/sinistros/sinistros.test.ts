import { describe, expect, it } from 'vitest'
import {
  etapaSinistroSchema,
  itemModeloSchema,
  progressoChecklist,
  sinistroSchema,
  tipoSinistroSchema,
} from './esquemas'

const U = '11111111-1111-4111-8111-111111111111'
const base = {
  apolice_id: U,
  tipo_sinistro_id: U,
  responsavel_id: U,
  etapa: 'comunicado',
  data_ocorrencia: '01/12/2026',
}

describe('sinistro', () => {
  it('aceita datas e valores brasileiros', () => {
    expect(
      sinistroSchema.parse({
        ...base,
        valor_prejuizo: 'R$ 80.000,00',
        hora_ocorrencia: '22:30',
        item_id: '',
      }),
    ).toMatchObject({
      data_ocorrencia: '2026-12-01',
      valor_prejuizo: 80000,
      hora_ocorrencia: '22:30',
      item_id: null,
    })
  })
  it('negado exige motivo; indenizado exige valor; ocorrência não pode ser no futuro', () => {
    expect(sinistroSchema.safeParse({ ...base, etapa: 'negado' }).success).toBe(false)
    expect(sinistroSchema.safeParse({ ...base, etapa: 'indenizado' }).success).toBe(false)
    expect(
      sinistroSchema.safeParse({ ...base, etapa: 'indenizado', valor_indenizado: '1.000,00' })
        .success,
    ).toBe(true)
    expect(sinistroSchema.safeParse({ ...base, data_ocorrencia: '01/01/2099' }).success).toBe(false)
  })
  it('mudança de etapa para negado pede motivo', () => {
    expect(etapaSinistroSchema.safeParse({ id: U, etapa: 'negado' }).success).toBe(false)
    expect(
      etapaSinistroSchema.safeParse({ id: U, etapa: 'negado', motivo_negativa: 'Sem cobertura' })
        .success,
    ).toBe(true)
  })
})

describe('configuração', () => {
  it('tipo com ramos e item do modelo', () => {
    expect(
      tipoSinistroSchema.parse({
        nome: 'Granizo',
        ordem: '',
        ramos: JSON.stringify([U]),
        ativo: 'on',
      }),
    ).toEqual({
      nome: 'Granizo',
      ordem: 100,
      ramos: [U],
      ativo: true,
    })
    expect(
      itemModeloSchema.parse({ tipo_sinistro_id: U, documento: ' Laudo meteorológico ' }),
    ).toEqual({
      tipo_sinistro_id: U,
      documento: 'Laudo meteorológico',
      obrigatorio: false,
    })
  })
})

describe('progresso do checklist', () => {
  it('conta recebidos e enviados, ignora os que não se aplicam', () => {
    expect(
      progressoChecklist([
        { status: 'recebido', obrigatorio: true },
        { status: 'enviado', obrigatorio: true },
        { status: 'pendente', obrigatorio: true },
        { status: 'pendente', obrigatorio: false },
        { status: 'dispensado', obrigatorio: true },
      ]),
    ).toEqual({ total: 4, ok: 2, pendentesObrigatorios: 1, percentual: 50 })
  })
})
