import { describe, expect, it } from 'vitest'
import { novoAndamentoSchema, notaAndamentoSchema, vincularAndamentoSchema } from './esquemas'
import {
  autorDoMovimento,
  haQuanto,
  lerAbaAndamento,
  lerSituacaoAndamento,
  tomDoMovimento,
} from './tipos'

const nomes = { u1: 'Guilherme Gomes', u2: 'Marco Túlio Ferreira' }

describe('abas', () => {
  it('lê a aba e a situação com padrão seguro', () => {
    expect(lerAbaAndamento('sinistro')).toBe('sinistro')
    expect(lerAbaAndamento('a_vincular')).toBe('a_vincular')
    expect(lerAbaAndamento('qualquer')).toBe('endosso')
    expect(lerSituacaoAndamento('encerrado')).toBe('encerrado')
    expect(lerSituacaoAndamento(undefined)).toBe('aberto')
  })
})

describe('quem participou', () => {
  it('recebido: remetente e de qual caixa', () => {
    expect(
      autorDoMovimento(
        { tipo: 'recebido', pessoa: 'emissao@sompo.com.br', usuario_id: 'u1', resumo: 'x' },
        nomes,
      ),
    ).toBe('De emissao@sompo.com.br · caixa de Guilherme')
  })
  it('enviado: quem mandou e para quem', () => {
    expect(
      autorDoMovimento(
        { tipo: 'enviado', pessoa: 'Para: João da Silva', usuario_id: 'u2', resumo: 'x' },
        nomes,
      ),
    ).toBe('Marco → Para: João da Silva')
  })
  it('anotação: quem anotou; sem ninguém, "Sistema"', () => {
    expect(
      autorDoMovimento({ tipo: 'nota', pessoa: null, usuario_id: 'u1', resumo: 'x' }, nomes),
    ).toBe('Guilherme')
    expect(
      autorDoMovimento({ tipo: 'nota', pessoa: null, usuario_id: null, resumo: 'x' }, nomes),
    ).toBe('Sistema')
    expect(tomDoMovimento('nota')).toBe('destaque')
    expect(tomDoMovimento('recebido')).toBe('padrao')
  })
})

describe('há quanto tempo', () => {
  const agora = new Date('2026-12-09T15:00:00-03:00')
  it('hoje, ontem e dias, no fuso de São Paulo', () => {
    expect(haQuanto('2026-12-09T08:00:00-03:00', agora)).toBe('hoje')
    expect(haQuanto('2026-12-08T23:30:00-03:00', agora)).toBe('ontem')
    expect(haQuanto('2026-12-04T10:00:00-03:00', agora)).toBe('há 5 dias')
  })
})

describe('formulários (Zod)', () => {
  const id = '2bfa6d8f-6683-4277-8c82-1ea25d8b83eb'
  it('novo caso precisa de tipo e título; referência e nota são opcionais', () => {
    const ok = novoAndamentoSchema.safeParse({ tipo: 'endosso', titulo: 'Inclusão de caminhão' })
    expect(ok.success && ok.data.referencia).toBe(null)
    expect(novoAndamentoSchema.safeParse({ tipo: 'outro', titulo: 'x y' }).success).toBe(false)
    expect(novoAndamentoSchema.safeParse({ tipo: 'cotacao', titulo: ' ' }).success).toBe(false)
  })
  it('anotação e vínculo', () => {
    expect(notaAndamentoSchema.safeParse({ id, texto: 'Liguei para o cliente' }).success).toBe(true)
    expect(notaAndamentoSchema.safeParse({ id, texto: '' }).success).toBe(false)
    expect(vincularAndamentoSchema.safeParse({ id, referencia: '529.982.247-25' }).success).toBe(
      true,
    )
    expect(vincularAndamentoSchema.safeParse({ id, referencia: '12' }).success).toBe(false)
  })
})
