import { describe, expect, it } from 'vitest'
import {
  ehPdfDaApolice,
  normalizarNumeroSac,
  seguradoraCorresponde,
  tipoPeloNome,
} from './protocolo'

describe('importação do SacWeb', () => {
  it('normaliza o número da apólice do SAC', () => {
    expect(normalizarNumeroSac('A0000001035431667288')).toBe('1035431667288')
    expect(normalizarNumeroSac('A000999608930I047428')).toBe('999608930I047428')
    expect(normalizarNumeroSac('517720268Q550006925')).toBe('517720268Q550006925')
    expect(normalizarNumeroSac('1035.005.029-119')).toBe('1035005029119')
  })
  it('casa a seguradora pelo nome', () => {
    expect(seguradoraCorresponde('HDI', 'HDI SEGUROS')).toBe(true)
    expect(seguradoraCorresponde('FATOR', 'FATOR SEGURADORA S/A')).toBe(true)
    expect(seguradoraCorresponde('TOKIO MARINE', 'TOKIO MARINE SEGURADORA')).toBe(true)
    expect(seguradoraCorresponde('ALLIANZ', 'ALFA SEGUROS')).toBe(false)
  })
  it('reconhece o PDF da apólice', () => {
    expect(ehPdfDaApolice('APOLICESAC-00113915-APOLICE.PDF')).toBe(true)
    expect(ehPdfDaApolice('BOLETO-APOLICE.pdf')).toBe(false)
    expect(ehPdfDaApolice('foto.jpg')).toBe(false)
    expect(ehPdfDaApolice('APOLICESAC-00110324-PDFCIA.pdf')).toBe(true)
    expect(ehPdfDaApolice('documento.pdf', 'Apólice')).toBe(true)
    expect(ehPdfDaApolice('APOLICESAC-00113915-PROPOSTA.PDF')).toBe(false)
  })
  it('sugere o tipo de documento', () => {
    const tipos = [
      { id: 'a', nome: 'Apólice' },
      { id: 'p', nome: 'Proposta' },
      { id: 'o', nome: 'Outro' },
    ]
    expect(tipoPeloNome('APOLICESAC-00113915-PROPOSTA.PDF', tipos)).toBe('p')
    expect(tipoPeloNome('x-apolice.pdf', tipos)).toBe('a')
    expect(tipoPeloNome('planilha.xlsx', tipos)).toBe('o')
    expect(tipoPeloNome('APOLICESAC-00110324-PDFCIA.pdf', tipos, 'Apólice')).toBe('a')
  })
})
