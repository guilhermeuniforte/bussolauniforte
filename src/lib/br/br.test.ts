import { describe, expect, it } from 'vitest'
import {
  cepValido,
  cnpjValido,
  cpfValido,
  dataBrParaIso,
  documentoValido,
  moedaParaNumero,
  placaValida,
  telefoneUtilValido,
  telefoneValido,
} from './validacoes'
import {
  mascaraCep,
  mascaraCnpj,
  mascaraCpf,
  mascaraCpfCnpj,
  mascaraData,
  mascaraMoeda,
  mascaraPlaca,
  mascaraTelefone,
  mascaraTelefoneUtil,
} from './mascaras'

describe('CPF', () => {
  it('valida os dígitos verificadores', () => {
    expect(cpfValido('529.982.247-25')).toBe(true)
    expect(cpfValido('52998224725')).toBe(true)
    expect(cpfValido('529.982.247-24')).toBe(false)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(cpfValido('123')).toBe(false)
  })
  it('formata', () => {
    expect(mascaraCpf('52998224725')).toBe('529.982.247-25')
    expect(mascaraCpf('5299')).toBe('529.9')
  })
})

describe('CNPJ', () => {
  it('valida o CNPJ numérico', () => {
    expect(cnpjValido('11.222.333/0001-81')).toBe(true)
    expect(cnpjValido('11222333000181')).toBe(true)
    expect(cnpjValido('11.222.333/0001-82')).toBe(false)
    expect(cnpjValido('00.000.000/0000-00')).toBe(false)
  })
  it('valida o CNPJ alfanumérico (exemplo oficial da Receita: 12.ABC.345/01DE-35)', () => {
    expect(cnpjValido('12.ABC.345/01DE-35')).toBe(true)
    expect(cnpjValido('12abc34501de35')).toBe(true)
    expect(cnpjValido('12.ABC.345/01DE-36')).toBe(false)
  })
  it('formata e decide entre CPF e CNPJ', () => {
    expect(mascaraCnpj('11222333000181')).toBe('11.222.333/0001-81')
    expect(mascaraCnpj('12abc34501de35')).toBe('12.ABC.345/01DE-35')
    expect(mascaraCpfCnpj('52998224725')).toBe('529.982.247-25')
    expect(mascaraCpfCnpj('112223330001')).toBe('11.222.333/0001')
    expect(documentoValido('529.982.247-25')).toBe(true)
    expect(documentoValido('11.222.333/0001-81')).toBe(true)
  })
})

describe('placa, CEP, telefone, data e moeda', () => {
  it('placa antiga e Mercosul', () => {
    expect(placaValida('ABC-1234')).toBe(true)
    expect(placaValida('abc1d23')).toBe(true)
    expect(placaValida('AB12345')).toBe(false)
    expect(mascaraPlaca('abc1234')).toBe('ABC-1234')
    expect(mascaraPlaca('abc1d23')).toBe('ABC1D23')
  })
  it('CEP', () => {
    expect(cepValido('01310-100')).toBe(true)
    expect(cepValido('0131010')).toBe(false)
    expect(mascaraCep('01310100')).toBe('01310-100')
  })
  it('telefone fixo e celular', () => {
    expect(telefoneValido('(11) 98765-4321')).toBe(true)
    expect(telefoneValido('(11) 3456-7890')).toBe(true)
    expect(telefoneValido('(11) 8765-432')).toBe(false)
    expect(telefoneValido('(11) 88765-4321')).toBe(false)
    expect(mascaraTelefone('11987654321')).toBe('(11) 98765-4321')
    expect(mascaraTelefone('1134567890')).toBe('(11) 3456-7890')
  })
  it('data dd/mm/aaaa', () => {
    expect(dataBrParaIso('29/02/2028')).toBe('2028-02-29')
    expect(dataBrParaIso('29/02/2027')).toBeNull()
    expect(dataBrParaIso('31/04/2026')).toBeNull()
    expect(mascaraData('02122026')).toBe('02/12/2026')
  })
  it('moeda em reais', () => {
    expect(mascaraMoeda('123456')).toBe('R$ 1.234,56')
    expect(mascaraMoeda('5')).toBe('R$ 0,05')
    expect(mascaraMoeda('')).toBe('')
    expect(moedaParaNumero('R$ 1.234,56')).toBe(1234.56)
    expect(moedaParaNumero('abc')).toBeNull()
  })
})

describe('telefone de atendimento (Módulo 31)', () => {
  it('aceita 0800, 4004 e o telefone comum', () => {
    expect(telefoneUtilValido('0800-770-9400')).toBe(true)
    expect(telefoneUtilValido('0300 789 1234')).toBe(true)
    expect(telefoneUtilValido('4004-1234')).toBe(true)
    expect(telefoneUtilValido('3003-4321')).toBe(true)
    expect(telefoneUtilValido('(31) 3333-4444')).toBe(true)
    expect(telefoneUtilValido('(31) 98888-7777')).toBe(true)
    expect(telefoneUtilValido('0800-770-940')).toBe(false)
    expect(telefoneUtilValido('5004-1234')).toBe(false)
  })
  it('formata conforme o tipo', () => {
    expect(mascaraTelefoneUtil('08007709400')).toBe('0800-770-9400')
    expect(mascaraTelefoneUtil('40041234')).toBe('4004-1234')
    expect(mascaraTelefoneUtil('31988887777')).toBe('(31) 98888-7777')
  })
})
