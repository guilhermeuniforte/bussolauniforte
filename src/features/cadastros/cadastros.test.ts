import { describe, expect, it } from 'vitest'
import { calcularDivisao, dividirIgualmente, somaPercentuais } from './comissao'
import { parceiroSchema, regraSchema, seguradoraSchema } from './esquemas'

describe('divisão da comissão', () => {
  it('Uniforte + dois corretores (exemplo do Guilherme)', () => {
    // Prêmio líquido R$ 10.000; seguradora paga 25%; Uniforte fica com 40% da comissão;
    // os 60% restantes divididos meio a meio entre Guilherme e Francisco.
    const r = calcularDivisao(10000, 25, 40, [
      { id: 'g', nome: 'Guilherme', percentual: 50 },
      { id: 'f', nome: 'Francisco', percentual: 50 },
    ])
    expect(r.comissaoTotal).toBe(2500)
    expect(r.parceiro).toBe(1000)
    expect(r.totalCorretores).toBe(1500)
    expect(r.corretores.map((c) => c.valor)).toEqual([750, 750])
  })

  it('três corretores: os centavos fecham a conta', () => {
    const p = dividirIgualmente(3)
    expect(p).toEqual([33.34, 33.33, 33.33])
    expect(somaPercentuais(p.map((percentual) => ({ percentual })))).toBe(100)
    const r = calcularDivisao(1000, 20, 30, [
      { id: 'a', nome: 'A', percentual: p[0] },
      { id: 'b', nome: 'B', percentual: p[1] },
      { id: 'c', nome: 'C', percentual: p[2] },
    ])
    expect(r.totalCorretores).toBe(140)
    expect(r.corretores.reduce((s, c) => s + c.valor, 0)).toBeCloseTo(140, 2)
  })

  it('um corretor só fica com toda a parte dos corretores', () => {
    const r = calcularDivisao(3000, 20, 50, [{ id: 'm', nome: 'Marco Túlio', percentual: 100 }])
    expect(r.corretores[0].valor).toBe(300)
  })
})

describe('validação dos cadastros', () => {
  it('seguradora: CNPJ formatado, site com https e campos vazios como null', () => {
    const s = seguradoraSchema.parse({
      nome: ' Porto Seguro ',
      cnpj: '61198164000160',
      site: 'portoseguro.com.br',
      razao_social: '',
      ativa: 'on',
    })
    expect(s.nome).toBe('Porto Seguro')
    expect(s.cnpj).toBe('61.198.164/0001-60')
    expect(s.site).toBe('https://portoseguro.com.br')
    expect(s.razao_social).toBeNull()
    expect(s.ativa).toBe(true)
  })

  it('recusa CNPJ inválido e e-mail inválido', () => {
    expect(
      seguradoraSchema.safeParse({ nome: 'X Seguros', cnpj: '11.111.111/1111-11' }).success,
    ).toBe(false)
    expect(parceiroSchema.safeParse({ nome: 'Uniforte', email: 'sem-arroba' }).success).toBe(false)
  })

  it('regra de comissão: percentuais em branco, com vírgula ou fora da faixa', () => {
    const r = regraSchema.parse({
      percentual_comissao: '25,5',
      percentual_parceiro: '',
      seguradora_id: '',
    })
    expect(r.percentual_comissao).toBe(25.5)
    expect(r.percentual_parceiro).toBeNull()
    expect(r.seguradora_id).toBeNull()
    expect(regraSchema.safeParse({ percentual_comissao: '120' }).success).toBe(false)
    expect(regraSchema.safeParse({ percentual_comissao: 'abc' }).success).toBe(false)
  })
})
