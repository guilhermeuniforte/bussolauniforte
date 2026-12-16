import { describe, expect, it } from 'vitest'
import { novoAndamentoSchema, notaAndamentoSchema, vincularAndamentoSchema } from './esquemas'
import {
  solicitanteDoCaso,
  statusDoCaso,
  autorDoMovimento,
  haQuanto,
  lerAbaAndamento,
  lerSituacaoAndamento,
  tituloBloco,
  tomDoMovimento,
} from './tipos'

const nomes = { u1: 'Guilherme Gomes', u2: 'Marco Túlio Ferreira' }

describe('abas', () => {
  it('lê a aba e a situação com padrão seguro', () => {
    expect(lerAbaAndamento('cotacao')).toBe('cotacao')
    // Sinistros têm aba própria: fora de Em andamento.
    expect(lerAbaAndamento('sinistro')).toBe('endosso')
    expect(lerAbaAndamento('a_vincular')).toBe('endosso')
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
  it('novo caso precisa de tipo, título e referência do cliente; nota é opcional', () => {
    const ok = novoAndamentoSchema.safeParse({
      tipo: 'endosso',
      titulo: 'Inclusão de caminhão',
      referencia: '26.31.0001',
    })
    expect(ok.success && ok.data.nota).toBe(null)
    expect(
      novoAndamentoSchema.safeParse({ tipo: 'endosso', titulo: 'Inclusão de caminhão' }).success,
    ).toBe(false)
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

describe('bloco de cada caso', () => {
  const base = {
    titulo: 'RE: Documentos',
    cliente_nome: 'Transportes Ágil',
    ramo: null,
    numero_apolice: null,
    numero_sinistro: null,
  }
  it('sinistro mostra o número do sinistro e o cliente', () => {
    expect(tituloBloco({ ...base, tipo: 'sinistro', numero_sinistro: '531.2026.00123' })).toEqual({
      titulo: 'Sinistro 531.2026.00123',
      cliente: 'Transportes Ágil',
    })
  })
  it('endosso mostra ramo e apólice; sem número, o assunto; sem cliente, avisa', () => {
    expect(
      tituloBloco({ ...base, tipo: 'endosso', ramo: 'RCTR-C', numero_apolice: '5500038425' })
        .titulo,
    ).toBe('Endosso RCTR-C 5500038425')
    expect(tituloBloco({ ...base, tipo: 'cotacao', cliente_nome: null })).toEqual({
      titulo: 'Cotação RE: Documentos',
      cliente: '—',
    })
  })
})

describe('lista do Em andamento (Módulo 29C)', () => {
  it('status pelo último movimento', () => {
    expect(statusDoCaso('aberto', 'enviado')).toEqual({ rotulo: 'Aguard. retorno', tom: 'atencao' })
    expect(statusDoCaso('aberto', 'recebido').rotulo).toBe('Em andamento')
    expect(statusDoCaso('aberto', 'nota').rotulo).toBe('Em andamento')
    expect(statusDoCaso('aberto', null).rotulo).toBe('Novo')
    expect(statusDoCaso('encerrado', 'enviado').rotulo).toBe('Encerrado')
  })
  it('solicitante: quem enviou primeiro; senão, a caixa que recebeu', () => {
    const nomes = { u1: 'Marco Túlio', u2: 'Francisco Gomes' }
    expect(
      solicitanteDoCaso(
        [
          { tipo: 'recebido', usuario_id: 'u2' },
          { tipo: 'enviado', usuario_id: 'u1' },
          { tipo: 'recebido', usuario_id: 'u2' },
        ],
        nomes,
      ),
    ).toBe('Marco')
    expect(solicitanteDoCaso([{ tipo: 'recebido', usuario_id: 'u2' }], nomes)).toBe('Francisco')
    expect(solicitanteDoCaso([], nomes)).toBeNull()
  })
})
