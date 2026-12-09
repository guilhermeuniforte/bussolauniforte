import { describe, expect, it } from 'vitest'
import {
  contatoClienteSchema,
  bemSchema,
  clienteRapidoSchema,
  clienteSchema,
  enderecoSchema,
  extrasReceitaSchema,
  vinculoSchema,
} from './esquemas'

const base = { status: 'ativo' }
const uuidA = '10000000-0000-4000-8000-000000000001'
const uuidB = '10000000-0000-4000-8000-000000000002'

describe('cliente', () => {
  it('aceita empresa com CNPJ válido e guarda só letras e números', () => {
    const r = clienteSchema.safeParse({
      ...base,
      tipo: 'pj',
      nome: 'Fulano Transportes',
      documento: '11.222.333/0001-81',
    })
    expect(r.success).toBe(true)
    expect(r.data?.documento).toBe('11222333000181')
  })

  it('recusa CPF inválido e CNPJ num cadastro de pessoa física', () => {
    expect(
      clienteSchema.safeParse({ ...base, tipo: 'pf', nome: 'João', documento: '111.111.111-11' })
        .success,
    ).toBe(false)
    expect(
      clienteSchema.safeParse({
        ...base,
        tipo: 'pf',
        nome: 'João',
        documento: '11.222.333/0001-81',
      }).success,
    ).toBe(false)
  })

  it('aceita CNPJ alfanumérico', () => {
    expect(
      clienteSchema.safeParse({
        ...base,
        tipo: 'pj',
        nome: 'Nova',
        documento: '12.ABC.345/01DE-35',
      }).success,
    ).toBe(true)
  })

  it('documento é opcional (parentes e prospects)', () => {
    expect(
      clienteSchema.safeParse({ ...base, tipo: 'pf', nome: 'Francisco Meireles' }).success,
    ).toBe(true)
  })

  it('converte datas, valores e limpa campos que não são do tipo', () => {
    const r = clienteSchema.parse({
      ...base,
      tipo: 'pf',
      nome: 'João Antônio',
      data_nascimento: '05/01/1980',
      renda_mensal: 'R$ 15.000,00',
      estado_civil: 'casado',
      cnh_numero: '012.345.678-90',
      faturamento_anual: 'R$ 1.000,00',
      nome_fantasia: 'Não deveria ficar',
    })
    expect(r.data_nascimento).toBe('1980-01-05')
    expect(r.renda_mensal).toBe(15000)
    expect(r.cnh_numero).toBe('01234567890')
    expect(r.faturamento_anual).toBeNull()
    expect(r.nome_fantasia).toBeNull()
  })

  it('recusa data impossível e CEP inválido', () => {
    const r = clienteSchema.safeParse({
      ...base,
      tipo: 'pj',
      nome: 'X Ltda',
      data_nascimento: '31/02/2020',
      cep: '00000-000',
    })
    expect(r.success).toBe(false)
    const campos = r.error?.issues.map((i) => i.path[0])
    expect(campos).toContain('data_nascimento')
    const e = enderecoSchema.safeParse({
      cliente_id: uuidA,
      tipo: 'principal',
      cep: '00000-000',
      cidade: 'São Paulo',
    })
    expect(e.success).toBe(false)
  })

  it('cadastro rápido valida o documento quando informado', () => {
    expect(clienteRapidoSchema.safeParse({ tipo: 'pf', nome: 'Francisco' }).success).toBe(true)
    expect(
      clienteRapidoSchema.safeParse({ tipo: 'pf', nome: 'Francisco', documento: '123' }).success,
    ).toBe(false)
  })
})

describe('vínculo', () => {
  it('"a pessoa escolhida é sócia deste cliente" vira origem = escolhida', () => {
    const v = vinculoSchema.parse({
      cliente_id: uuidA,
      outro_id: uuidB,
      tipo: 'socio',
      sentido: 'chega',
      participacao: '50,5',
    })
    expect(v).toMatchObject({
      cliente_origem_id: uuidB,
      cliente_destino_id: uuidA,
      tipo: 'socio',
      participacao: 50.5,
    })
  })

  it('"este cliente é pai do escolhido" vira origem = cliente; participação só vale para sócio', () => {
    const v = vinculoSchema.parse({
      cliente_id: uuidA,
      outro_id: uuidB,
      tipo: 'pai_mae',
      sentido: 'sai',
      participacao: '30',
    })
    expect(v).toMatchObject({
      cliente_origem_id: uuidA,
      cliente_destino_id: uuidB,
      participacao: null,
    })
  })

  it('não vincula o cliente a ele mesmo', () => {
    expect(
      vinculoSchema.safeParse({
        cliente_id: uuidA,
        outro_id: uuidA,
        tipo: 'conjuge',
        sentido: 'chega',
      }).success,
    ).toBe(false)
  })
})

describe('bem', () => {
  it('veículo guarda a placa sem traço e o resto em dados', () => {
    const b = bemSchema.parse({
      cliente_id: uuidA,
      tipo: 'veiculo',
      descricao: 'Scania',
      placa: 'abc-1234',
      chassi: '9BS123',
      marca: 'Scania',
    })
    expect(b.placa).toBe('ABC1234')
    expect(b.dados).toEqual({ chassi: '9BS123', marca: 'Scania' })
  })

  it('placa só vale para veículo e placa inválida é recusada', () => {
    expect(
      bemSchema.parse({ cliente_id: uuidA, tipo: 'imovel', descricao: 'Galpão', placa: 'ABC1D23' })
        .placa,
    ).toBeNull()
    expect(
      bemSchema.safeParse({ cliente_id: uuidA, tipo: 'veiculo', descricao: 'Carro', placa: 'AB12' })
        .success,
    ).toBe(false)
  })
})

describe('endereço e dados da Receita', () => {
  it('endereço precisa de CEP, logradouro ou cidade e formata o CEP', () => {
    expect(enderecoSchema.safeParse({ cliente_id: uuidA, tipo: 'cobranca' }).success).toBe(false)
    const e = enderecoSchema.parse({
      cliente_id: uuidA,
      tipo: 'entrega',
      cep: '01310100',
      principal: 'on',
    })
    expect(e).toMatchObject({ cep: '01310-100', principal: true })
  })

  it('aceita os sócios da Receita com tipo e CNPJ da empresa sócia', () => {
    const r = extrasReceitaSchema.safeParse({
      socios: [
        {
          nome: 'Ciclano Holding Ltda',
          qualificacao: 'Sócio',
          tipo: 'pj',
          documento: '11222333000181',
        },
        { nome: 'João Antônio', qualificacao: 'Sócio-Administrador', tipo: 'pf', documento: null },
      ],
    })
    expect(r.success).toBe(true)
  })
})

describe('contato do cliente: vários telefones e e-mails', () => {
  const base = { cliente_id: '00000000-0000-4000-8000-000000000001', nome: 'Maria' }
  it('aceita listas e descarta campos vazios', () => {
    const r = contatoClienteSchema.safeParse({
      ...base,
      telefones: ['(31) 99999-0000', '', '(31) 3333-0000'],
      emails: ['Maria@Exemplo.com', ''],
    })
    expect(r.success).toBe(true)
    if (r.success) {
      expect(r.data.telefones).toEqual(['(31) 99999-0000', '(31) 3333-0000'])
      expect(r.data.emails).toEqual(['maria@exemplo.com'])
      // Colunas antigas vão nulas: o banco preenche com o primeiro item.
      expect(r.data).toMatchObject({ telefone: null, email: null, whatsapp: null })
    }
  })
  it('recusa telefone ou e-mail inválido', () => {
    expect(contatoClienteSchema.safeParse({ ...base, telefones: ['123'] }).success).toBe(false)
    expect(contatoClienteSchema.safeParse({ ...base, emails: ['sem-arroba'] }).success).toBe(false)
  })
  it('um valor só (campo único) vira lista', () => {
    const r = contatoClienteSchema.safeParse({ ...base, telefones: '(31) 99999-0000' })
    expect(r.success && r.data.telefones).toEqual(['(31) 99999-0000'])
  })
})
