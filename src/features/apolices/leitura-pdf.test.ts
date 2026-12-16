import { describe, expect, it } from 'vitest'
import { apoliceCompleta, dataIso, lerApoliceDoPdf, lerComissao, lerVigencia } from './leitura-pdf'

const ctx = {
  seguradoras: [
    { id: 'allianz', nome: 'ALLIANZ', cnpj: '61573796000166' },
    { id: 'sompo', nome: 'SOMPO', cnpj: null },
    { id: 'porto', nome: 'PORTO SEGURO' },
    { id: 'gente', nome: 'GENTE' },
  ],
  ramos: [
    { id: 'rctrc', nome: 'RCTR-C' },
    { id: 'rcdc', nome: 'RC-DC' },
    { id: 'rcv', nome: 'RC-V' },
    { id: 'resid', nome: 'Residencial' },
  ],
}

const ALLIANZ_RCTRC = `Página 1 de 3  Nº Proposta: 142353908  /        0
Transportes
RCTR-C
Nº. da Apólice: 517720268Q540007355
Nº. da Proposta: 142353908
Certificado de Seguro
Olá, RONALDO ZANONI FILHO ME,
Encontra-se segurada nesta companhia, através da apólice de RCTR-C Resp.Civil do Transportador
Rodoviário-Carga, Nº 2026.54.0007355 sob administração de: UNIFORTE ADMC E CORRETAGEM
A cobertura concedida pelo seguro começa às 24 (vinte e quatro) horas do dia 14/12/2026 para o
seu início, e finda às 24 horas do dia 14/12/2027.
Allianz Seguros S.A. Código: 5177 | CNPJ: 061.573.796/0001-66 IE: 108.063.509.113
BELO HORIZONTE, 14 de Dezembro de 2026`

const SOMPO_RCV = `CARTA Nº 93458RC-V/2026
São Paulo, 14 de dezembro de 2026.
DECLARAÇÃO DE SEGURO
Declaramos para os devidos fins que RONALDO ZANONI FILHO, inscrita no CNPJ nº
11.171.714/0001-89 contratou nesta Seguradora o seguro de RC-V (Transportador), com
vigência a partir das 24h00m de 14/12/2026 até as 24h00m de 14/12/2027, que ampara Danos
através do número da Apólice abaixo identificada:
Ramo 0659 - RC-V: Responsabilidade Civil de Veículo - Transportador Rodoviário de Carga
Apólice nº 5910018298
SOMPO SEGUROS S.A. - 61.383.493/0001-80`

describe('leitura da apólice no PDF (Módulo 40)', () => {
  it('certificado Allianz RCTR-C', () => {
    const a = lerApoliceDoPdf(ALLIANZ_RCTRC, ctx)
    expect(a).toMatchObject({
      seguradoraId: 'allianz',
      ramoId: 'rctrc',
      numeroApolice: '517720268Q540007355',
      numeroProposta: '142353908',
      inicio: '2026-12-14',
      fim: '2027-12-14',
    })
    expect(apoliceCompleta(a)).toBe(true)
  })
  it('declaração Sompo RC-V', () => {
    const a = lerApoliceDoPdf(SOMPO_RCV, ctx)
    expect(a).toMatchObject({
      seguradoraId: 'sompo',
      ramoId: 'rcv',
      numeroApolice: '5910018298',
      inicio: '2026-12-14',
      fim: '2027-12-14',
    })
    expect(apoliceCompleta(a)).toBe(true)
  })
  it('sem seguradora ou vigência clara não fica completa', () => {
    const a = lerApoliceDoPdf('Proposta de seguro residencial nº 123456789 da gente', ctx)
    expect(a.seguradoraId).toBe(null)
    expect(apoliceCompleta(a)).toBe(false)
  })
  it('lê vigência "de ... a ..." e prêmio', () => {
    expect(lerVigencia('Vigência: 01/02/2027 a 01/02/2028')).toEqual({
      inicio: '2027-02-01',
      fim: '2028-02-01',
    })
    const a = lerApoliceDoPdf(
      'PORTO SEGURO CIA DE SEGUROS. Apólice nº 0531.2027.123456 Seguro Residencial. Vigência das 24h de 10/03/2027 às 24h de 10/03/2028. Prêmio líquido R$ 1.234,56 IOF R$ 91,11',
      ctx,
    )
    expect(a).toMatchObject({
      seguradoraId: 'porto',
      ramoId: 'resid',
      numeroApolice: '0531.2027.123456',
      premioLiquido: 1234.56,
      iof: 91.11,
    })
  })
  it('data inválida não passa', () => {
    expect(dataIso('31/02/2027')).toBe(null)
  })
})

describe('comissão informada no e-mail ou na proposta', () => {
  it('lê o percentual e ignora co-corretagem', () => {
    expect(lerComissao('Comissão: 25%')).toBe(25)
    expect(lerComissao('Segue com comissão de 17,5 % conforme combinado')).toBe(17.5)
    expect(lerComissao('Incluir co-corretagem: 30% MT SEGUROS')).toBe(null)
    expect(lerComissao('comissão 80%')).toBe(null)
  })
})

describe('ramo pelo assunto do e-mail', () => {
  it('RC-DC do assunto vence "viagem" do texto do PDF', () => {
    const ctx = {
      seguradoras: [],
      ramos: [
        { id: 'rcdc', nome: 'RC-DC' },
        { id: 'viagem', nome: 'Viagem' },
      ],
    }
    const pdf = 'Condições: cobertura por viagem, cada viagem, limite por viagem. RC-DC'
    expect(lerApoliceDoPdf(pdf, ctx).ramoId).toBe('viagem')
    expect(
      lerApoliceDoPdf(pdf, ctx, 'APÓLICE EMITIDA RC-DC - DESVIO DE CARGA - LEMME').ramoId,
    ).toBe('rcdc')
  })
})
