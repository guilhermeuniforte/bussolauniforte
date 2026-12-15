import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { relatorioApolicesEmailPdf } from './apolices-email-pdf'

const base = {
  cliente: 'RONALDO ZANONI FILHO ME',
  inicio: '2026-12-14',
  fim: '2027-12-14',
  percentualParceiro: 40,
  parceiro: 'Uniforte Seguros',
  corretores: 'Marco Túlio, Francisco',
  premioLiquido: null,
  origemComissao: 'padrão' as const,
}

describe('relatório PDF das apólices cadastradas pelo e-mail', () => {
  it('gera um PDF com uma página por bloco de linhas', async () => {
    const itens = [
      {
        ...base,
        id: '1',
        ramo: 'RCTR-C',
        seguradora: 'ALLIANZ',
        numero: '517720268Q540007355',
        percentualComissao: 25,
      },
      {
        ...base,
        id: '2',
        ramo: 'RC-DC',
        seguradora: 'ALLIANZ',
        numero: '517720268Q550006921',
        percentualComissao: 25,
      },
      {
        ...base,
        id: '3',
        ramo: 'RC-V',
        seguradora: 'SOMPO',
        numero: '5910018298',
        percentualComissao: 18,
      },
    ]
    const pdf = await relatorioApolicesEmailPdf(itens, '2026-12-15')
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe('%PDF-')
    if (process.env.SALVAR_PDF) writeFileSync(process.env.SALVAR_PDF, pdf)
    const muitas = await relatorioApolicesEmailPdf(
      Array.from({ length: 40 }, (_, k) => ({ ...itens[0]!, id: String(k) })),
      '2026-12-15',
    )
    expect(muitas.length).toBeGreaterThan(pdf.length)
  })
})
