import { describe, expect, it } from 'vitest'
import type { DadosCnpj } from '@/integrations/dados-publicos/brasilapi'
import { formatarCnpj, secoesConsulta } from './formato'
import { consultaCnpjPdf } from './pdf'

const dados: DadosCnpj = {
  razaoSocial: 'RONALDO ZANONI FILHO',
  nomeFantasia: 'TRANSPORTES RONALDINHO',
  cnae: '4930-2/01 – Transporte rodoviário de carga, municipal',
  email: 'contato@exemplo.com',
  telefone: '3188967039',
  dataAbertura: '2009-09-24',
  situacao: 'Ativa',
  cep: '31814620',
  logradouro: 'Rua Waldomiro Lobo',
  numero: '640',
  complemento: '',
  bairro: 'Guarani',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  inscricaoEstadual: '',
  socios: [],
  cnaesSecundarios: ['5211-7/99 – Depósitos de mercadorias'],
}

describe('consulta CNPJ do Início (Módulo 44)', () => {
  it('formata o CNPJ e monta as seções sem linhas vazias', () => {
    expect(formatarCnpj('11171714000189')).toBe('11.171.714/0001-89')
    const s = secoesConsulta('11171714000189', dados)
    expect(s.map((x) => x.titulo)).toEqual([
      'Identificação',
      'Atividades',
      'Endereço e contato',
      'Quadro de sócios',
    ])
    const ident = s[0]!.linhas
    expect(ident.find((l) => l.rotulo === 'Data de abertura')?.valor).toBe('24/09/2009')
    expect(ident.find((l) => l.rotulo === 'Inscrição estadual')?.valor).toBe(
      'Não informada na consulta',
    )
    expect(s[2]!.linhas[0]!.valor).toBe(
      'Rua Waldomiro Lobo, 640 – Guarani – Belo Horizonte/MG – CEP 31814-620',
    )
    expect(s[2]!.linhas[1]!.valor).toBe('(31) 8896-7039')
  })
  it('gera o PDF', async () => {
    const pdf = await consultaCnpjPdf('11171714000189', dados, new Date('2026-12-16T12:00:00Z'))
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe('%PDF-')
  })
})
