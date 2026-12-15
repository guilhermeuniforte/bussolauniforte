import { describe, expect, it } from 'vitest'
import {
  chaveFatura,
  ehCandidataFatura,
  inicioVarredura,
  anexoDeFatura,
  competenciaDoEmail,
  destinatariosExternos,
  ehLembrete,
  lerBoleto,
  linhaDigitavelValida,
  pareceFatura,
  senhasDoDocumento,
  textoParaBusca,
  vencimentoPeloFator,
  itemDaApolice,
  lerDemonstrativoPorto,
} from './fatura-email'
import { marcarFaturasSchema } from './esquemas'
import {
  agruparPorCliente,
  competenciaDoMes,
  filtrarFaturas,
  lerFiltroFatura,
  lerMesFatura,
  percentualEnviadas,
  resumir,
  vencimentoDoMes,
} from './periodo'

describe('mês das faturas', () => {
  it('faturas de dezembro são as averbações de novembro e vencem em 31/12', () => {
    expect(competenciaDoMes('2026-12')).toBe('2026-11-01')
    expect(vencimentoDoMes('2026-12')).toBe('2026-12-31')
  })
  it('janeiro volta para dezembro do ano anterior; fevereiro bissexto', () => {
    expect(competenciaDoMes('2027-01')).toBe('2026-12-01')
    expect(vencimentoDoMes('2028-02')).toBe('2028-02-29')
    expect(vencimentoDoMes('2027-02')).toBe('2027-02-28')
  })
  it('lê o mês e o filtro da URL com padrão seguro', () => {
    expect(lerMesFatura('2027-03', '2026-12-09')).toBe('2027-03')
    expect(lerMesFatura('2027-13', '2026-12-09')).toBe('2026-12')
    expect(lerMesFatura(undefined, '2026-12-09')).toBe('2026-12')
    expect(lerMesFatura('2026-11', '2026-12-09')).toBe('2026-11')
    expect(lerMesFatura('2026-06', '2026-12-09')).toBe('2026-06')
    expect(lerMesFatura('2026-05', '2026-12-09')).toBe('2026-06')
    expect(lerMesFatura('2025-06', '2026-12-09')).toBe('2026-06')
    expect(lerFiltroFatura('pendente')).toBe('pendente')
    expect(lerFiltroFatura('x')).toBe('todas')
  })
})

describe('resumo', () => {
  const linhas = [
    { situacao: 'enviada' },
    { situacao: 'enviada' },
    { situacao: 'pendente' },
    { situacao: 'dispensada' },
  ]
  it('conta e calcula o % sem contar as sem movimento', () => {
    const r = resumir(linhas)
    expect(r).toEqual({ total: 4, enviadas: 2, sem_movimento: 1, faltam: 1 })
    expect(percentualEnviadas(r)).toBe(67)
  })
  it('sem faturas é 0%; só sem movimento é 100%', () => {
    expect(percentualEnviadas(resumir([]))).toBe(0)
    expect(percentualEnviadas(resumir([{ situacao: 'dispensada' }]))).toBe(100)
  })
})

describe('lista', () => {
  const base = {
    numero_apolice: '5500038425',
    seguradora: 'Sompo',
    ramo: 'RCTR-C',
    corretores: 'Francisco Gomes',
  }
  const linhas = [
    { ...base, cliente_id: 'a', cliente_nome: 'Transportes Ágil', situacao: 'pendente' },
    {
      ...base,
      cliente_id: 'a',
      cliente_nome: 'Transportes Ágil',
      situacao: 'enviada',
      ramo: 'RC-DC',
    },
    { ...base, cliente_id: 'b', cliente_nome: 'Outra', situacao: 'pendente', corretores: null },
  ]
  it('agrupa por cliente na ordem recebida', () => {
    const g = agruparPorCliente(linhas)
    expect(g.map((x) => [x.cliente_nome, x.itens.length])).toEqual([
      ['Transportes Ágil', 2],
      ['Outra', 1],
    ])
  })
  it('filtra por situação e por texto sem acento', () => {
    expect(filtrarFaturas(linhas, 'pendente', '')).toHaveLength(2)
    expect(filtrarFaturas(linhas, 'todas', 'agil')).toHaveLength(2)
    expect(filtrarFaturas(linhas, 'todas', 'rc-dc')).toHaveLength(1)
    expect(filtrarFaturas(linhas, 'enviada', 'outra')).toHaveLength(0)
  })
})

describe('e-mail de fatura enviado', () => {
  const pdf = { name: 'Fatura_novembro.pdf', contentType: 'application/pdf' }
  it('precisa de anexo e de palavra de fatura', () => {
    expect(pareceFatura({ assunto: 'Faturas de novembro', corpo: '', anexos: [pdf] })).toBe(true)
    expect(
      pareceFatura({
        assunto: 'Segue',
        corpo: '',
        anexos: [{ name: 'boleto RCTR-C.pdf', contentType: 'application/pdf' }],
      }),
    ).toBe(true)
    expect(pareceFatura({ assunto: 'Faturas de novembro', corpo: '', anexos: [] })).toBe(false)
    expect(
      pareceFatura({
        assunto: 'Proposta de seguro',
        corpo: 'Segue a proposta',
        anexos: [{ name: 'proposta.pdf' }],
      }),
    ).toBe(false)
  })
  it('resposta ou encaminhamento só conta se o assunto falar de fatura', () => {
    expect(pareceFatura({ assunto: 'RE: Sinistro', corpo: 'segue o boleto', anexos: [pdf] })).toBe(
      false,
    )
    expect(pareceFatura({ assunto: 'ENC: Boleto apólice', corpo: '', anexos: [pdf] })).toBe(true)
  })
  it('anexo embutido (assinatura) não conta', () => {
    expect(anexoDeFatura({ name: 'logo.png', contentType: 'image/png', isInline: true })).toBe(
      false,
    )
    expect(anexoDeFatura({ name: 'planilha.xlsx', contentType: 'application/vnd.ms-excel' })).toBe(
      false,
    )
  })
  it('texto para busca acha o número da apólice escrito de qualquer jeito', () => {
    const t = textoParaBusca('Apólice: A0000000005501001604', 'Nº 55.0100.1604')
    expect(t).toContain('5501001604')
    expect(t).not.toContain('.')
  })
  it('mês da averbação vem do e-mail (exemplo real da Central de Relacionamento)', () => {
    expect(
      competenciaDoEmail(
        'FATURAMENTO 10/2026 – JULIO CESAR OLIVEIRA SOUZA RC-DC - DESVIO DE CARGA',
        '',
      ),
    ).toBe('2026-10-01')
    expect(competenciaDoEmail('Fatura', 'Referente a Averbação do Mês: 9/2026')).toBe('2026-09-01')
    expect(competenciaDoEmail('Boleto', 'sem mês')).toBe(null)
  })
  it('mês da fatura pelo PDF da Sura ("OUTUBRO/26") ou pelo nome do arquivo', () => {
    expect(competenciaDoEmail('Mês e Ano de Competência\n5501001604\nOUTUBRO/26')).toBe(
      '2026-10-01',
    )
    expect(competenciaDoEmail('FATURAEMPRESARIALSAC-00008665-10-2026-FATURACIA.PDF')).toBe(
      '2026-10-01',
    )
    expect(competenciaDoEmail('Março/2027')).toBe('2027-03-01')
  })
  it('lembrete de pagamento não é envio de fatura', () => {
    expect(ehLembrete('LEMBRETE DE PAGAMENTO DA FATURA')).toBe(true)
    expect(ehLembrete('LEMBRETE DE VENCIMENTO DA FATURA')).toBe(true)
    expect(ehLembrete('FATURAMENTO 10/2026 – JULIO CESAR')).toBe(false)
  })
  it('linha digitável dá o valor e o vencimento (fator reiniciado em 2025)', () => {
    const b = lerBoleto(
      'Pagável em qualquer banco 34191.79001 01043.510047 91020.150008 1 16560000123456',
      '2026-12-05',
    )
    expect(b.valor).toBe(1234.56)
    expect(b.vencimento).toBe('2026-12-10')
    expect(vencimentoPeloFator(1656, '2026-12-05')).toBe('2026-12-10')
  })
  it('ignora sequência de números que não é linha digitável válida (Módulo 32)', () => {
    // Mesmo formato, mas com os dígitos verificadores errados: antes virava R$ 923 milhões.
    const t =
      'Ref 34191.79002 01043.510048 91020.150009 1 16569232098133\n(=) Valor do Documento R$ 1.073,80'
    expect(lerBoleto(t, '2026-12-05').valor).toBe(1073.8)
    expect(linhaDigitavelValida('34191790010104351004791020150008116560000123456')).toBe(true)
    expect(linhaDigitavelValida('34191790020104351004891020150009116569232098133')).toBe(false)
    // Números grudados no PDF ("991.342.697,58") não viram valor.
    expect(lerBoleto('Valor total 991.342.697,58', '2026-12-05').valor).toBe(null)
    expect(lerBoleto('Valor total 991.342.697,58 Valor total 1.073,80', '2026-12-05').valor).toBe(
      1073.8,
    )
  })
  it('sem linha digitável, usa os rótulos do boleto e do e-mail', () => {
    const b = lerBoleto(
      'Prêmio líquido: R$ 2.000,00  IOF: R$ 147,60  Valor do documento R$ 2.147,60\nData de Vencimento: 10/12/2026',
      '2026-12-05',
    )
    expect(b).toEqual({ valor: 2147.6, vencimento: '2026-12-10', premio_liquido: 2000, iof: 147.6 })
    expect(lerBoleto('nada aqui', '2026-12-05').valor).toBe(null)
  })
  it('fatura com IOF e total lado a lado (modelo Sura): fica o total, não o IOF', () => {
    const t = 'Custo Apólice:\nIOF:\nTotal a Pagar:\n 36,90\n 536,90\nR$\n 500,00'
    expect(lerBoleto(t, '2026-12-05').valor).toBe(536.9)
  })
  it('valor do boleto vence o da fatura', () => {
    const t =
      'Total a Pagar: 99,00\n(=)Valor Documento\n 536,90\n34191.09263 91780.562004 08052.300004 9 16560000053690'
    expect(lerBoleto(t, '2026-12-05')).toMatchObject({ valor: 536.9, vencimento: '2026-12-10' })
    expect(lerBoleto('Total a Pagar: 99,00\n(=)Valor Documento\n 536,90', '2026-12-05').valor).toBe(
      536.9,
    )
  })
  it('assunto "FATURAMENTO" com PDF conta como fatura', () => {
    expect(
      pareceFatura({
        assunto: 'FATURAMENTO 10/2026 – JULIO CESAR',
        corpo: '',
        anexos: [{ name: 'FATURAEMPRESARIALSAC-00011267-10-2026-FATURACIA.PDF' }],
      }),
    ).toBe(true)
  })
  it('destinatários externos, sem os da corretora e sem repetir', () => {
    expect(
      destinatariosExternos(
        [
          'Financeiro@Cliente.com.br',
          'francisco@uniforteseguros.com.br',
          'financeiro@cliente.com.br',
          null,
        ],
        'uniforteseguros.com.br',
      ),
    ).toEqual(['financeiro@cliente.com.br'])
  })
})

describe('marcar faturas (Zod)', () => {
  const id = '2bfa6d8f-6683-4277-8c82-1ea25d8b83eb'
  it('aceita o pedido válido e recusa competência fora do dia 1', () => {
    expect(
      marcarFaturasSchema.safeParse({
        apolices: [id],
        competencia: '2026-11-01',
        situacao: 'enviada',
      }).success,
    ).toBe(true)
    expect(
      marcarFaturasSchema.safeParse({
        apolices: [id],
        competencia: '2026-11-15',
        situacao: 'enviada',
      }).success,
    ).toBe(false)
    expect(
      marcarFaturasSchema.safeParse({
        apolices: [],
        competencia: '2026-11-01',
        situacao: 'enviada',
      }).success,
    ).toBe(false)
    expect(
      marcarFaturasSchema.safeParse({ apolices: [id], competencia: '2026-11-01', situacao: 'paga' })
        .success,
    ).toBe(false)
  })
})

describe('fila de faturas (Módulo 25.3)', () => {
  const base = {
    remetente: 'faturamento@uniforteseguros.com.br',
    destinatarios: ['cliente@tnslog.com.br', 'francisco@uniforteseguros.com.br'],
    assunto: 'FATURAMENTO 11/2026 – TNS LOG TRANSPORTES E LOGISTICA LTDA RC-DC - DESVIO DE CARGA',
    corpo: '',
    temAnexo: true,
  }
  const dom = 'uniforteseguros.com.br'
  it('põe na fila o e-mail do Faturamento para o cliente com anexo', () => {
    expect(ehCandidataFatura(base, dom)).toBe(true)
  })
  it('fica de fora: sem anexo, de fora da corretora, só interno ou lembrete', () => {
    expect(ehCandidataFatura({ ...base, temAnexo: false }, dom)).toBe(false)
    expect(ehCandidataFatura({ ...base, remetente: 'cobranca@sompo.com.br' }, dom)).toBe(false)
    // Só a Central de Relacionamento e o Faturamento mandam faturas (D159).
    expect(
      ehCandidataFatura({ ...base, remetente: 'marco.tulio@uniforteseguros.com.br' }, dom),
    ).toBe(false)
    expect(
      ehCandidataFatura(
        { ...base, remetente: 'CentralDeRelacionamento@uniforteseguros.com.br' },
        dom,
      ),
    ).toBe(true)
    expect(
      ehCandidataFatura({ ...base, destinatarios: ['marco.tulio@uniforteseguros.com.br'] }, dom),
    ).toBe(false)
    expect(
      ehCandidataFatura({ ...base, assunto: 'LEMBRETE DE VENCIMENTO DA FATURA - TNS' }, dom),
    ).toBe(false)
    expect(ehCandidataFatura({ ...base, assunto: 'Apólice renovada' }, dom)).toBe(false)
  })
  it('mesma chave para o mesmo e-mail em caixas diferentes', () => {
    const a = chaveFatura(
      'Faturamento@uniforteseguros.com.br',
      '2026-12-11T05:06:05Z',
      'FATURAMENTO  11/2026 – Ação',
    )
    const b = chaveFatura(
      'faturamento@uniforteseguros.com.br',
      '2026-12-11T05:06:05.000Z',
      'faturamento 11/2026 – acao',
    )
    expect(a).toBe(b)
    expect(chaveFatura('f@x', '2026-12-11T05:06:06Z', 'FATURAMENTO')).not.toBe(
      chaveFatura('f@x', '2026-12-11T05:06:05Z', 'FATURAMENTO'),
    )
  })
  it('varredura começa no mês anterior, nunca antes de dezembro/2026', () => {
    expect(inicioVarredura('2026-12-11')).toBe('2026-12-01T03:00:00Z')
    expect(inicioVarredura('2027-01-05')).toBe('2026-12-01T03:00:00Z')
    expect(inicioVarredura('2027-03-20')).toBe('2027-02-01T03:00:00Z')
  })
})

describe('senha do PDF protegido (Porto Seguro, Módulo 37)', () => {
  it('usa os 4 primeiros dígitos do CPF ou CNPJ', () => {
    expect(senhasDoDocumento('11.444.777/0001-61')).toEqual(['1144'])
    expect(senhasDoDocumento('529.982.247-25')).toEqual(['5299'])
    expect(senhasDoDocumento(null)).toEqual([])
    expect(senhasDoDocumento('12')).toEqual([])
  })
})

describe('fatura da Porto com RCTR-C e RC-DC no mesmo boleto', () => {
  const uma = `Demonstrativo de Prêmios
Descrições Ramo Totais
654-RCTR-C
Sucursal/apólice 6-10654060040052150011
Nº fatura 3075625
Prêmio líquido 700,00
I.O.F. 51,66
Prêmio total 751,66Fatura Porto Seguro Transportes`
  const duas = `Demonstrativo de Prêmios
Descrições Ramo Totais
654-RCTR-C 655-RC-DC
Sucursal/apólice 6-10654060040053310011 6-10655060040038200011
Prêmio líquido 700,00 1.200,50 1.900,50
I.O.F. 51,66 88,60 140,26
Prêmio total 751,66 1.289,10 2.040,76`
  it('lê o ramo único', () => {
    expect(lerDemonstrativoPorto(uma)).toEqual([
      {
        ramo: '654-RCTR-C',
        apolice: '610654060040052150011',
        premio_liquido: 700,
        iof: 51.66,
        valor: 751.66,
      },
    ])
  })
  it('separa o valor de cada ramo e ignora a coluna Totais', () => {
    const itens = lerDemonstrativoPorto(duas)
    expect(itens.map((i) => [i.ramo, i.valor, i.premio_liquido, i.iof])).toEqual([
      ['654-RCTR-C', 751.66, 700, 51.66],
      ['655-RC-DC', 1289.1, 1200.5, 88.6],
    ])
    expect(itemDaApolice(itens, { numero: '4003820', ramo: 'RC-DC' })?.valor).toBe(1289.1)
    expect(itemDaApolice(itens, { numero: '4005331', ramo: 'RCTR-C' })?.valor).toBe(751.66)
    expect(itemDaApolice(itens, { numero: null, ramo: 'RC-DC' })?.valor).toBe(1289.1)
  })
})
