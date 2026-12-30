import { describe, expect, it } from 'vitest'
import {
  acharUsuario,
  converter,
  dataSac,
  documentoSac,
  janelasMensais,
  normalizarNumero,
  numeroSac,
  separarCodigo,
  type Produtor,
} from './protocolo'

const F = 'u-francisco'
const M = 'u-marco'
const G = 'u-guilherme'
const PRODUTORES: Produtor[] = [
  {
    codigo: 'P40',
    papel: 'corretor',
    usuario_id: F,
    nomes: ['FRANCISCO GOMES', 'FRANCISCO DE ASSIS DE SOUZA GOMES'],
  },
  {
    codigo: 'P8',
    papel: 'corretor',
    usuario_id: M,
    nomes: ['MARCO TULIO FERREIRA', 'MARCO TULIO GOMES FERREIRA'],
  },
  { codigo: 'P365', papel: 'corretor', usuario_id: G, nomes: ['GUILHERME GOMES'] },
  { codigo: 'P174', papel: 'corretor', usuario_id: G, nomes: ['GUILHERME GOMES'] },
  { codigo: 'E2', papel: 'gestor', usuario_id: F, nomes: ['FRANCISCO GOMES'] },
]

describe('quem é quem no SAC', () => {
  it('separa o código do nome', () => {
    expect(separarCodigo('MARCO TULIO FERREIRA # P8')).toEqual({
      nome: 'MARCO TULIO FERREIRA',
      codigo: 'P8',
    })
    expect(separarCodigo('Francisco Gomes')).toEqual({ nome: 'FRANCISCO GOMES', codigo: null })
  })
  it('acha pelo código, pelo nome e respeita o papel', () => {
    expect(acharUsuario('MARCO TULIO FERREIRA # P8', PRODUTORES)).toBe(M)
    expect(acharUsuario('GUILHERME GOMES # P174', PRODUTORES)).toBe(G)
    expect(acharUsuario('Marco Túlio Gomes Ferreira', PRODUTORES)).toBe(M)
    expect(acharUsuario('GUILHERME GOMES - TÉCNICO', PRODUTORES)).toBe(G)
    expect(acharUsuario('JESSICA FRANCISCO # P86', PRODUTORES)).toBeNull()
    expect(acharUsuario('FRANCISCO GOMES', PRODUTORES, 'gestor')).toBe(F)
    expect(acharUsuario('FRANCISCO GOMES # E2', PRODUTORES, 'gestor')).toBe(F)
    expect(acharUsuario('FRANCISCO GOMES # P40', PRODUTORES, 'gestor')).toBeNull()
    expect(acharUsuario('', PRODUTORES)).toBeNull()
  })
})

describe('valores do Excel', () => {
  it('datas por número de série e dd/mm/aaaa', () => {
    expect(dataSac(46358)).toBe('2026-12-02')
    expect(dataSac('46358')).toBe('2026-12-02')
    expect(dataSac('05/11/2026')).toBe('2026-11-05')
    expect(dataSac('')).toBeNull()
    expect(dataSac('0')).toBeNull()
  })
  it('números, documentos e numeração de apólice', () => {
    expect(numeroSac('1.18')).toBe(1.18)
    expect(numeroSac('-1.718,45')).toBe(-1718.45)
    expect(numeroSac('')).toBeNull()
    expect(documentoSac('56.322.657/0001-20')).toBe('56322657000120')
    expect(documentoSac('123')).toBeNull()
    expect(normalizarNumero('A0000000005500038425')).toBe('5500038425')
    expect(normalizarNumero('517720268Q540003134')).toBe('517720268Q540003134')
  })
  it('janelas mensais respeitam o período', () => {
    expect(janelasMensais('2025-12-15', '2026-02-10')).toEqual([
      { inicio: '2025-12-15', fim: '2025-12-31' },
      { inicio: '2026-01-01', fim: '2026-01-31' },
      { inicio: '2026-02-01', fim: '2026-02-10' },
    ])
  })
})

describe('conversão dos relatórios', () => {
  it('comissão de corretor: só os nossos, pelo código', () => {
    const cab = [
      'Segurado',
      'Apolice',
      'EndFat',
      'Seguradora',
      'Produto',
      'Depósito',
      'Np',
      'ComRecebida',
      'ComRep',
      'RepasseDevido',
      'Admin',
      'VlAdmin',
      'VlLíquido',
      'Corretor',
      'ComCorretor',
      'ComAp',
      'Incidência',
      'PrLíquido',
    ]
    const r = converter(
      'comissoes',
      [
        cab,
        [
          'ISABELLA',
          '613922007924',
          '',
          'PORTO PREV',
          'PREVIDENCIA',
          46358,
          1,
          1.18,
          60,
          0.71,
          0,
          0,
          0.71,
          'FRANCISCO GOMES # P40',
          10,
          10,
          'Comissão bruta',
          311.1,
        ],
        [
          'ISABELLA',
          '613922007924',
          '',
          'PORTO PREV',
          'PREVIDENCIA',
          46358,
          1,
          1.18,
          60,
          0.71,
          0,
          0,
          0.71,
          'FRANCISCO GOMES # P40',
          10,
          10,
          'Comissão bruta',
          311.1,
        ],
        [
          'OUTRO',
          '999',
          '',
          'MAPFRE',
          'AUTO',
          46358,
          1,
          5,
          60,
          3,
          0,
          0,
          3,
          'GISELE REIS # P84',
          20,
          20,
          'x',
          100,
        ],
        ['', '', '', '', '', '', '', 18333.2],
      ],
      PRODUTORES,
    )
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({
      usuario_id: F,
      codigo_sac: 'P40',
      deposito: '2026-12-02',
      parcela: 1,
      valor_liquido: 0.71,
    })
    expect(r[0].chave).not.toBe(r[1].chave) // linhas idênticas viram duas
  })

  it('comissão de gestor fica com o gestor, nunca com o corretor', () => {
    const cab = [
      'Segurado',
      'Apolice',
      'EndFat',
      'Seguradora',
      'Produto',
      'Depósito',
      'Np',
      'ComRecebida',
      'ComRep',
      'RepasseDevido',
      'Admin',
      'VlAdmin',
      'VlLíquido',
      'Gestor',
      'Uniforte',
      'ComAp',
      'Incidência',
      'PrLíquido',
      'FamiliaUniforte',
      'Corretor1',
    ]
    const r = converter(
      'comissoes_gestor',
      [
        cab,
        [
          'JANAINA',
          '20003951',
          '',
          'PORTO PREV',
          'PREVIDENCIA',
          46358,
          241,
          0.35,
          0,
          0,
          9,
          0,
          0,
          'FRANCISCO GOMES # E2',
          10,
          10,
          'x',
          520.62,
          'PREV',
          'MARCO TULIO GOMES FERREIRA',
        ],
        [
          'JOAO',
          '20080310',
          '',
          'PORTO PREV',
          'PREVIDENCIA',
          46358,
          97,
          5.41,
          0,
          0,
          9,
          0,
          0,
          'DANIEL FONSECA # E10',
          12,
          12,
          'x',
          210.71,
          'PREV',
          'ANA',
        ],
      ],
      PRODUTORES,
    )
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({
      usuario_id: F,
      codigo_sac: 'E2',
      corretores: ['MARCO TULIO GOMES FERREIRA'],
    })
  })

  it('documentos (429): corretores com percentual e quem é da Bússola', () => {
    const cab = [
      'Cliente',
      'CpfCnpj',
      'NºApNaCia',
      'NºEndosso',
      'VigenciaAp',
      'InicioVigencia',
      'TérminoVigencia',
      'Fatura',
      'Produto',
      'PrLíquido',
      'Apolice',
      'VlrComissão',
      'ComRecebida',
      'DifComissao',
      'Corretor1',
      'C1',
      'Corretor1_1',
      'Imposto1',
      'TipoCorretor1',
      'Corretor2',
      'C2',
      'Corretora2',
      'Imposto2',
      'TipoCorretor2',
      'Corretora3',
      'C3',
      'Corretora3_1',
      'Imposto3',
      'TipoCorretor3',
      'Gestor',
      'Gestor_1',
      'Imposto',
      'TipoGestor',
      'ComGestor',
      'PrTotal',
      'Unidade',
      'Seguradora',
      'TipodoSeguro',
      'PrLiqCanc',
    ]
    const lin = [
      '040 TRANSPORTES',
      '56.322.657/0001-20',
      '5500038425',
      '',
      46330,
      46330,
      46695,
      '',
      'RC-DC',
      1000,
      25,
      250,
      0,
      0,
      'FRANCISCO GOMES',
      30,
      75,
      9,
      '',
      'MARCO TULIO FERREIRA',
      30,
      75,
      9,
      '',
      '',
      0,
      0,
      0,
      '',
      'FRANCISCO GOMES',
      0,
      9,
      '',
      0,
      1000,
      'BH',
      'SOMPO  SEGUROS S/A',
      'NOVO',
      1000,
    ]
    const r = converter('documentos', [cab, lin], PRODUTORES)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({
      documento: '56322657000120',
      tipo: 'NOVO',
      inicio: '2026-11-04',
      percentual_comissao: 25,
      usuarios: [F, M],
    })
    expect(r[0].corretores).toEqual([
      { nome: 'FRANCISCO GOMES', percentual: 30, valor: 75, usuario_id: F },
      { nome: 'MARCO TULIO FERREIRA', percentual: 30, valor: 75, usuario_id: M },
    ])
  })

  it('cotação de outro corretor fica de fora', () => {
    const cab = [
      'Corretor',
      'Corretor2',
      'CorretoraExter',
      'CpfCnpj',
      'Nome',
      'DatadeInício',
      'Cadastro',
      'ItemSegurado',
      'Produto',
      'MotivoNãoFecha',
      'Número',
      'PrBruto',
      'PrLíquido',
      'Situação',
      'Seguradora',
    ]
    const r = converter(
      'cotacoes',
      [
        cab,
        [
          'GUILHERME GOMES',
          '',
          '',
          '123.456.789-09',
          'FULANO',
          46300,
          46290,
          'HB20',
          'AUTO',
          '',
          '10',
          2000,
          1800,
          'FECHADA',
          'PORTO',
        ],
        [
          'DANIEL FONSECA',
          '',
          '',
          '111',
          'CICLANO',
          46300,
          46290,
          '',
          'AUTO',
          '',
          '11',
          1,
          1,
          'ABERTA',
          'HDI',
        ],
      ],
      PRODUTORES,
    )
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({
      usuarios: [G],
      documento: '12345678909',
      cadastro: '2026-09-25',
      situacao: 'FECHADA',
    })
  })
  it('apólice ativa repetida por item vira uma só, com as placas juntas', () => {
    const cab = [
      'Cliente',
      'CpfCnpj',
      'Seguradora',
      'Início',
      'Término',
      'NºApólice',
      'ComApo',
      'Corretor',
      'Corretor1',
      'Corretor2',
      'Corretor2_1',
      'Corretor3',
      'Corretor3_1',
      'Placa',
      'Produto',
      'PrLíquido',
    ]
    const base = [
      'FROTA LTDA',
      '56.322.657/0001-20',
      'HDI',
      46330,
      46695,
      'A123',
      20,
      'MARCO TULIO FERREIRA',
      60,
      '',
      0,
      '',
      0,
    ]
    const r = converter(
      'apolices',
      [cab, [...base, 'ABC1D23', 'FROTA', 5000], [...base, 'XYZ9K88', 'FROTA', 5000]],
      PRODUTORES,
    )
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ placa: 'ABC1D23, XYZ9K88', usuarios: [M] })
  })
})
