import { describe, expect, it } from 'vitest'
import {
  dataIsoValida,
  lerAba,
  lerMes,
  linkWhatsApp,
  navegarMes,
  periodoAniversarios,
  rotuloAnos,
  tipoComemoracao,
  rotuloDia,
  tituloMes,
} from './aniversarios'

describe('aniversariantes', () => {
  it('períodos: hoje, próximos 7 dias e mês (com fevereiro bissexto)', () => {
    expect(periodoAniversarios('hoje', '2026-12-09', '2026-12')).toEqual({
      inicio: '2026-12-09',
      fim: '2026-12-09',
    })
    expect(periodoAniversarios('semana', '2026-12-29', '2026-12')).toEqual({
      inicio: '2026-12-29',
      fim: '2027-01-04',
    })
    expect(periodoAniversarios('mes', '2026-12-09', '2028-02')).toEqual({
      inicio: '2028-02-01',
      fim: '2028-02-29',
    })
  })

  it('navega entre meses e anos', () => {
    expect(navegarMes('2026-12', 1)).toBe('2027-01')
    expect(navegarMes('2027-01', -1)).toBe('2026-12')
    expect(tituloMes('2027-03')).toBe('março de 2027')
  })

  it('lê aba e mês da URL com valores seguros', () => {
    expect(lerAba('mes')).toBe('mes')
    expect(lerAba('xpto')).toBe('semana')
    expect(lerMes('2027-13', '2026-12-09')).toBe('2026-12')
    expect(lerMes('2027-02', '2026-12-09')).toBe('2027-02')
  })

  it('textos de idade e fundação', () => {
    expect(rotuloAnos('pf', 45)).toBe('Faz 45 anos de idade')
    expect(rotuloAnos('pf', 1)).toBe('Faz 1 ano de idade')
    expect(rotuloAnos('pj', 12)).toBe('Faz 12 anos de fundação')
    expect(tipoComemoracao('pj')).toEqual({ rotulo: 'Fundação', tom: 'destaque' })
    expect(tipoComemoracao('pf')).toEqual({ rotulo: 'Aniversário', tom: 'ok' })
    expect(rotuloAnos('pj', 0)).toBe('Fundada este ano')
    expect(rotuloDia('2026-12-14')).toBe('segunda-feira, 14/12')
  })

  it('valida a data de abertura vinda da Receita', () => {
    expect(dataIsoValida('2010-05-21')).toBe('2010-05-21')
    expect(dataIsoValida('2010-02-30')).toBeNull()
    expect(dataIsoValida('')).toBeNull()
    expect(dataIsoValida(null)).toBeNull()
  })

  it('link do WhatsApp só para telefone com DDD', () => {
    expect(linkWhatsApp('(31) 99999-0000')).toBe('https://wa.me/5531999990000')
    expect(linkWhatsApp('5531999990000', 'Oi')).toBe('https://wa.me/5531999990000?text=Oi')
    expect(linkWhatsApp('9999-0000')).toBeNull()
  })
})

describe('pessoas incluídas e contatos (24.1)', () => {
  it('link vai para o cliente, ou para a empresa do contato/pessoa; sem empresa, sem link', async () => {
    const { linkAniversario, rotuloOrigem } = await import('./aniversarios')
    expect(linkAniversario({ origem: 'cliente', id: 'c1', cliente_id: 'c1' })).toBe('/clientes/c1')
    expect(linkAniversario({ origem: 'contato', id: 'k1', cliente_id: 'c2' })).toBe('/clientes/c2')
    expect(linkAniversario({ origem: 'pessoa', id: 'p1', cliente_id: null })).toBe(null)
    expect(rotuloOrigem('contato')).toBe('Contato de cliente')
    expect(rotuloOrigem('pessoa')).toBe('Incluída à mão')
    expect(rotuloOrigem('cliente')).toBe(null)
  })
  it('formulário da pessoa exige nome e data válida', async () => {
    const { pessoaAniversarioSchema } = await import('./esquemas')
    expect(
      pessoaAniversarioSchema.safeParse({ nome: 'Maria Souza', data_nascimento: '10/03/1980' })
        .success,
    ).toBe(true)
    expect(
      pessoaAniversarioSchema.safeParse({ nome: 'Maria Souza', data_nascimento: '' }).success,
    ).toBe(false)
    expect(
      pessoaAniversarioSchema.safeParse({ nome: 'Maria Souza', data_nascimento: '31/02/1980' })
        .success,
    ).toBe(false)
  })
})
