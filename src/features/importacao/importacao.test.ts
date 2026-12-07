import { describe, expect, it } from 'vitest'
import {
  lerPlanilhaUniforte,
  numero,
  data,
  veiculoDoDetalhe,
  formaPagamento,
  type Celula,
} from './planilha'
import {
  cepForaDaUf,
  chaveResolucao,
  conferir,
  sugerirCorretor,
  sugerirPorNome,
  type ContextoImportacao,
} from './conferir'

// Cabeçalho igual ao da exportação do sistema da Uniforte.
const CABECALHO = [
  'Cliente',
  'CpfCnpj',
  'DataNasc',
  'Profissão',
  'Email',
  'Email2',
  'TipoPessoa',
  'Produto',
  'NºApólice',
  'Classe',
  'Seguradora',
  'Detalhe',
  'Detalhe_1',
  'Início',
  'Término',
  'ComApo',
  'Iof',
  'PrBruto',
  'ValorIof',
  'PrLíquido',
  'Plminemp',
  'ComCorretor',
  'Corretor1',
  'Corretor1_1',
  'APagarProdução1',
  'Corretor2',
  'Corretor2_1',
  'APagarProdução2',
  'Corretor3',
  'Corretor3_1',
  'APagarProdução3',
  'Cobrança',
  'Parcelas',
  'Status',
  'Cep',
  'Rua',
  'Bairro',
  'Cidade',
  'Uf',
  'Fone1',
  'Fone2',
  'Fone3',
  'Número',
  'Complemento',
  'Fone4',
]

function linha(valores: Record<string, Celula>): Celula[] {
  return CABECALHO.map((c) => valores[c] ?? null)
}

const d = (s: string) => new Date(`${s}T00:00:00.000Z`)

const AUTO = linha({
  Cliente: 'MARIA TESTE',
  CpfCnpj: '529.982.247-25',
  DataNasc: d('1990-05-01'),
  Email: 'Maria@Exemplo.com',
  TipoPessoa: 'Física',
  Produto: 'AUTOMOVEL INDIVIDUAL',
  NºApólice: 'A0001',
  Classe: 'AUTOMOVEL',
  Seguradora: 'ZURICH MINAS BRASIL',
  Detalhe: 'FIAT TORO 2.0 (RFE-8B41)',
  Início: d('2026-07-25'),
  Término: d('2027-07-25'),
  ComApo: '15',
  Iof: '7,38',
  ValorIof: 188.23,
  PrLíquido: 2550.54,
  ComCorretor: 382.58,
  Corretor1: 'GUILHERME GOMES',
  Corretor1_1: 50,
  Cobrança: 'Débito em conta',
  Parcelas: 8,
  Status: 'EMITIDA',
  Cep: '34710-190',
  Uf: 'MG',
  Fone1: '(31) 99999-0000',
  Fone2: '(31) 3333-0000',
})
const CONSORCIO = linha({
  Cliente: 'JOAO TESTE',
  CpfCnpj: '153.509.460-56',
  Email: 'joao@exemplo.com',
  Produto: 'CONSORCIO AUTOMOVEL',
  NºApólice: 'C0001',
  Classe: 'CONSORCIO',
  Seguradora: 'PORTO CONSORCIO BH',
  Início: d('2026-08-10'),
  Término: d('2033-04-10'),
  ComApo: '0,57',
  ComCorretor: 1995,
  Corretor1: 'ANA PAULA LOPES',
  Corretor1_1: 30,
  Corretor2: 'GUILHERME GOMES',
  Corretor2_1: 30,
  Status: 'EMITIDA',
  Cep: '03471-022',
  Uf: 'MG',
})
const CANCELADA = linha({
  ...Object.fromEntries(CABECALHO.map((c, i) => [c, AUTO[i]])),
  NºApólice: 'A0002',
  Status: 'CANCELADA',
})
const MATRIZ: Celula[][] = [CABECALHO, AUTO, CONSORCIO, CANCELADA, ['.'], ['TOTAIS']]

const CTX: ContextoImportacao = {
  seguradoras: [
    { id: 's-zurich', nome: 'ZURICH' },
    { id: 's-porto', nome: 'PORTO SEGURO' },
  ],
  ramos: [{ id: 'r-auto', nome: 'Auto' }],
  corretores: [{ id: 'u-gui', nome: 'Guilherme Gomes Ferreira' }],
  instituicoes: [],
  produtos: [],
  parceiroId: 'p-uni',
  dePara: [{ tipo: 'ramo', origem: 'AUTOMOVEL', acao: 'mapear', destino_id: 'r-auto' }],
  apolices: [],
  contratos: [],
  clientes: [],
  emails: [],
}

describe('leitura da planilha da Uniforte', () => {
  it('converte números, datas, pagamento e veículo', () => {
    expect(numero('0,57')).toBe(0.57)
    expect(numero('1.234,56')).toBe(1234.56)
    expect(numero(12)).toBe(12)
    expect(numero(null)).toBe(0)
    expect(data(d('2026-07-25'))).toBe('2026-07-25')
    expect(data('05/03/2026')).toBe('2026-03-05')
    expect(formaPagamento('Cartão de crédito')).toBe('cartao')
    expect(formaPagamento('Débito em conta')).toBe('debito')
    expect(veiculoDoDetalhe('HONDA XRE 300 (PRJ-7901)')).toEqual({
      descricao: 'HONDA XRE 300',
      placa: 'PRJ7901',
    })
  })

  it('lê as linhas e ignora em branco e totais', () => {
    const r = lerPlanilhaUniforte(MATRIZ)
    if (!r.ok) throw new Error(r.erro)
    expect(r.linhas).toHaveLength(3)
    expect(r.ignoradas).toBe(2)
    const [a, c] = r.linhas
    expect(a.linha).toBe(2)
    expect(a.cliente).toMatchObject({
      documento: '52998224725',
      email: 'maria@exemplo.com',
      telefone: '31999990000',
      tipo: 'pf',
    })
    expect(a.cliente.observacoes).toContain('3133330000')
    expect(a).toMatchObject({
      numero: 'A0001',
      classe: 'AUTOMOVEL',
      seguradora: 'ZURICH MINAS BRASIL',
      inicio: '2026-07-25',
    })
    expect(a.veiculo).toEqual({ descricao: 'FIAT TORO 2.0', placa: 'RFE8B41' })
    expect(c.consorcio).toBe(true)
    expect(c.corretores).toEqual([
      { nome: 'ANA PAULA LOPES', percentual: 30 },
      { nome: 'GUILHERME GOMES', percentual: 30 },
    ])
  })

  it('recusa planilha que não é a da Uniforte', () => {
    expect(lerPlanilhaUniforte([['Nome', 'Valor']]).ok).toBe(false)
  })
})

describe('sugestões e checagens', () => {
  it('sugere seguradora pelo nome ou pela primeira palavra', () => {
    expect(sugerirPorNome('ZURICH MINAS BRASIL', CTX.seguradoras)).toBe('s-zurich')
    expect(sugerirPorNome('PORTO SEGURO', CTX.seguradoras)).toBe('s-porto')
    expect(sugerirPorNome('MAPFRE', CTX.seguradoras)).toBeNull()
  })
  it('sugere corretor quando todas as palavras batem', () => {
    expect(sugerirCorretor('GUILHERME GOMES', CTX.corretores)).toBe('u-gui')
    expect(sugerirCorretor('ANA PAULA LOPES', CTX.corretores)).toBeNull()
    expect(sugerirCorretor('GUILHERME GOMES', [{ id: 'u', nome: 'Guilherme' }])).toBe('u')
    expect(
      sugerirCorretor('GUILHERME GOMES', [
        { id: 'a', nome: 'Guilherme' },
        { id: 'b', nome: 'Guilherme Gomes Ferreira' },
      ]),
    ).toBeNull()
  })
  it('acha CEP de outra UF', () => {
    expect(cepForaDaUf('03471-022', 'MG')).toBe(true)
    expect(cepForaDaUf('34710-220', 'MG')).toBe(false)
    expect(cepForaDaUf('01001-000', 'SP')).toBe(false)
  })
})

describe('conferência', () => {
  const r = lerPlanilhaUniforte(MATRIZ)
  if (!r.ok) throw new Error(r.erro)

  it('aponta pendências e trava o que não tem correspondente', () => {
    const c = conferir(r.linhas, CTX, {}, {}, '2026-12-07')
    const ana = c.pendencias.find((p) => p.origem === 'ANA PAULA LOPES')
    expect(ana).toMatchObject({ tipo: 'corretor', resolvida: false, bloqueia: true })
    expect(c.pendencias.find((p) => p.tipo === 'instituicao')).toMatchObject({
      resolvida: false,
      bloqueia: false,
    })
    const [auto, cons, canc] = c.linhas
    expect(auto.situacao).toBe('nova')
    expect(auto.item?.apolice).toMatchObject({
      seguradora_id: 's-zurich',
      ramo_id: 'r-auto',
      percentual_parceiro: 50,
    })
    expect(cons.situacao).toBe('pendente')
    expect(cons.motivos).toContain('Informe o valor da carta (a planilha não traz).')
    expect(cons.cepSuspeito).toBe(true)
    expect(canc.situacao).toBe('fora')
  })

  it('com as escolhas da tela, monta o consórcio (parte sem usuário vai para a Uniforte)', () => {
    const c = conferir(
      r.linhas,
      CTX,
      { [chaveResolucao('corretor', 'ANA PAULA LOPES')]: { acao: 'parceiro' } },
      { 3: { valorCarta: 50000, cep: '34710-220' } },
      '2026-12-07',
    )
    const cons = c.linhas[1]
    expect(cons.situacao).toBe('nova')
    expect(cons.cepSuspeito).toBe(false)
    expect(cons.item?.consorcio).toMatchObject({
      valor_carta: 50000,
      percentual_comissao: 3.99,
      meses_comissao: 7,
      percentual_parceiro: 70,
      prazo_meses: 80,
      instituicao_id: null,
      instituicao_nome: 'Porto consorcio bh',
    })
    expect(cons.item?.corretores).toEqual([{ corretor_id: 'u-gui', percentual: 30 }])
    expect(cons.item?.consorcio?.observacoes).toContain('ANA PAULA LOPES 30%')
  })

  it('apólice já cadastrada fica de fora e e-mail repetido pode ser limpo', () => {
    const ctx = {
      ...CTX,
      apolices: ['s-zurich|A0001'],
      emails: [{ email: 'maria@exemplo.com', documento: '11122233344' }],
    }
    const c = conferir(r.linhas, ctx, {}, {}, '2026-12-07')
    expect(c.linhas[0].situacao).toBe('existe')
    expect(c.linhas[0].emailDuplicado).toBe(true)
    const semRepetida = conferir(
      r.linhas,
      { ...ctx, apolices: [] },
      {},
      { 2: { semEmail: true } },
      '2026-12-07',
    )
    expect(semRepetida.linhas[0].item?.cliente.email).toBeNull()
  })

  it('de-para salvo vale mais que a sugestão', () => {
    const c = conferir(
      r.linhas,
      {
        ...CTX,
        dePara: [
          ...CTX.dePara,
          {
            tipo: 'seguradora',
            origem: 'ZURICH MINAS BRASIL',
            acao: 'mapear',
            destino_id: 's-porto',
          },
        ],
      },
      {},
      {},
      '2026-12-07',
    )
    expect(c.linhas[0].item?.apolice?.seguradora_id).toBe('s-porto')
  })
})
