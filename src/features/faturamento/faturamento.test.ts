import { describe, expect, it } from 'vitest'
import { anexoDeFatura, destinatariosExternos, numerosNoTexto, pareceFatura } from './fatura-email'
import { marcarFaturasSchema } from './esquemas'
import {
  agruparPorCliente,
  competenciaDoMes,
  filtrarFaturas,
  lerFiltroFatura,
  lerMesFatura,
  percentualEnviadas,
  resumir,
  vencimentoDoMes,
} from './periodo'

describe('mês das faturas', () => {
  it('faturas de dezembro são as averbações de novembro e vencem em 31/12', () => {
    expect(competenciaDoMes('2026-12')).toBe('2026-11-01')
    expect(vencimentoDoMes('2026-12')).toBe('2026-12-31')
  })
  it('janeiro volta para dezembro do ano anterior; fevereiro bissexto', () => {
    expect(competenciaDoMes('2027-01')).toBe('2026-12-01')
    expect(vencimentoDoMes('2028-02')).toBe('2028-02-29')
    expect(vencimentoDoMes('2027-02')).toBe('2027-02-28')
  })
  it('lê o mês e o filtro da URL com padrão seguro', () => {
    expect(lerMesFatura('2027-03', '2026-12-09')).toBe('2027-03')
    expect(lerMesFatura('2027-13', '2026-12-09')).toBe('2026-12')
    expect(lerMesFatura(undefined, '2026-12-09')).toBe('2026-12')
    expect(lerFiltroFatura('pendente')).toBe('pendente')
    expect(lerFiltroFatura('x')).toBe('todas')
  })
})

describe('resumo', () => {
  const linhas = [
    { situacao: 'enviada' },
    { situacao: 'enviada' },
    { situacao: 'pendente' },
    { situacao: 'dispensada' },
  ]
  it('conta e calcula o % sem contar as sem movimento', () => {
    const r = resumir(linhas)
    expect(r).toEqual({ total: 4, enviadas: 2, sem_movimento: 1, faltam: 1 })
    expect(percentualEnviadas(r)).toBe(67)
  })
  it('sem faturas é 0%; só sem movimento é 100%', () => {
    expect(percentualEnviadas(resumir([]))).toBe(0)
    expect(percentualEnviadas(resumir([{ situacao: 'dispensada' }]))).toBe(100)
  })
})

describe('lista', () => {
  const base = {
    numero_apolice: '5500038425',
    seguradora: 'Sompo',
    ramo: 'RCTR-C',
    corretores: 'Francisco Gomes',
  }
  const linhas = [
    { ...base, cliente_id: 'a', cliente_nome: 'Transportes Ágil', situacao: 'pendente' },
    {
      ...base,
      cliente_id: 'a',
      cliente_nome: 'Transportes Ágil',
      situacao: 'enviada',
      ramo: 'RC-DC',
    },
    { ...base, cliente_id: 'b', cliente_nome: 'Outra', situacao: 'pendente', corretores: null },
  ]
  it('agrupa por cliente na ordem recebida', () => {
    const g = agruparPorCliente(linhas)
    expect(g.map((x) => [x.cliente_nome, x.itens.length])).toEqual([
      ['Transportes Ágil', 2],
      ['Outra', 1],
    ])
  })
  it('filtra por situação e por texto sem acento', () => {
    expect(filtrarFaturas(linhas, 'pendente', '')).toHaveLength(2)
    expect(filtrarFaturas(linhas, 'todas', 'agil')).toHaveLength(2)
    expect(filtrarFaturas(linhas, 'todas', 'rc-dc')).toHaveLength(1)
    expect(filtrarFaturas(linhas, 'enviada', 'outra')).toHaveLength(0)
  })
})

describe('e-mail de fatura enviado', () => {
  const pdf = { name: 'Fatura_novembro.pdf', contentType: 'application/pdf' }
  it('precisa de anexo e de palavra de fatura', () => {
    expect(pareceFatura({ assunto: 'Faturas de novembro', corpo: '', anexos: [pdf] })).toBe(true)
    expect(
      pareceFatura({
        assunto: 'Segue',
        corpo: '',
        anexos: [{ name: 'boleto RCTR-C.pdf', contentType: 'application/pdf' }],
      }),
    ).toBe(true)
    expect(pareceFatura({ assunto: 'Faturas de novembro', corpo: '', anexos: [] })).toBe(false)
    expect(
      pareceFatura({
        assunto: 'Proposta de seguro',
        corpo: 'Segue a proposta',
        anexos: [{ name: 'proposta.pdf' }],
      }),
    ).toBe(false)
  })
  it('resposta ou encaminhamento só conta se o assunto falar de fatura', () => {
    expect(pareceFatura({ assunto: 'RE: Sinistro', corpo: 'segue o boleto', anexos: [pdf] })).toBe(
      false,
    )
    expect(pareceFatura({ assunto: 'ENC: Boleto apólice', corpo: '', anexos: [pdf] })).toBe(true)
  })
  it('anexo embutido (assinatura) não conta', () => {
    expect(anexoDeFatura({ name: 'logo.png', contentType: 'image/png', isInline: true })).toBe(
      false,
    )
    expect(anexoDeFatura({ name: 'planilha.xlsx', contentType: 'application/vnd.ms-excel' })).toBe(
      false,
    )
  })
  it('acha números de apólice e deixa datas e valores de fora', () => {
    expect(
      numerosNoTexto('Boleto apólice 55.00038425 vencimento 31/12/2026 valor R$ 1.234,56'),
    ).toEqual(['5500038425'])
    expect(numerosNoTexto('Fatura 1005500008937.pdf', 'nº 0005400064450')).toEqual([
      '1005500008937',
      '5400064450',
    ])
  })
  it('destinatários externos, sem os da corretora e sem repetir', () => {
    expect(
      destinatariosExternos(
        [
          'Financeiro@Cliente.com.br',
          'francisco@uniforteseguros.com.br',
          'financeiro@cliente.com.br',
          null,
        ],
        'uniforteseguros.com.br',
      ),
    ).toEqual(['financeiro@cliente.com.br'])
  })
})

describe('marcar faturas (Zod)', () => {
  const id = '2bfa6d8f-6683-4277-8c82-1ea25d8b83eb'
  it('aceita o pedido válido e recusa competência fora do dia 1', () => {
    expect(
      marcarFaturasSchema.safeParse({
        apolices: [id],
        competencia: '2026-11-01',
        situacao: 'enviada',
      }).success,
    ).toBe(true)
    expect(
      marcarFaturasSchema.safeParse({
        apolices: [id],
        competencia: '2026-11-15',
        situacao: 'enviada',
      }).success,
    ).toBe(false)
    expect(
      marcarFaturasSchema.safeParse({
        apolices: [],
        competencia: '2026-11-01',
        situacao: 'enviada',
      }).success,
    ).toBe(false)
    expect(
      marcarFaturasSchema.safeParse({ apolices: [id], competencia: '2026-11-01', situacao: 'paga' })
        .success,
    ).toBe(false)
  })
})
