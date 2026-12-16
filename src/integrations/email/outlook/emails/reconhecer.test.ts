import { describe, expect, it } from 'vitest'
import {
  detectarCategoria,
  etapaDoEmail,
  nomeBateComAssunto,
  nomePessoaDoAssunto,
  normalizarNumero,
  reconhecer,
  valeOlhar,
  type ContextoEmail,
} from './reconhecer'

const ctx: ContextoEmail = {
  seguradoras: [
    { id: 'porto', nome: 'Porto Seguro', dominios: ['portoseguro.com.br'] },
    { id: 'tokio', nome: 'Tokio Marine', dominios: ['tokiomarine.com.br'] },
  ],
  clientes: [{ email: 'joao@transportesilva.com.br', cliente_id: 'cli-1' }],
  modelos: [],
  dominioInterno: 'uniforteseguros.com.br',
}

const vazio = { corpo: '', textosPdf: [] as string[] }

describe('categoria', () => {
  it('reconhece pelo assunto', () => {
    expect(detectarCategoria('Aviso de Sinistro nº 12345', '', [], null)).toBe('sinistro')
    expect(detectarCategoria('Endosso emitido - Apólice 0531.12.345678', '', [], null)).toBe(
      'endosso',
    )
    expect(detectarCategoria('Sua apólice digital está disponível', '', [], null)).toBe(
      'apolice_emitida',
    )
    expect(detectarCategoria('2ª via de boleto', '', [], null)).toBe('boleto')
    expect(detectarCategoria('Renovação do seguro auto', '', [], null)).toBe('renovacao')
    expect(detectarCategoria('Cotação frota', '', [], null)).toBe('cotacao')
    expect(detectarCategoria('Reunião de amanhã', 'oi, tudo bem?', [], null)).toBeNull()
  })
  it('regras da seguradora vêm antes das gerais', () => {
    const modelos = [
      {
        seguradora_id: 'porto',
        categoria: 'apolice_emitida' as const,
        assunto_contem: 'Documento do Seguro',
        regex_apolice: null,
        regex_sinistro: null,
        regex_endosso: null,
      },
    ]
    expect(detectarCategoria('Documento do seguro - Fulano', '', modelos, 'porto')).toBe(
      'apolice_emitida',
    )
    expect(detectarCategoria('Documento do seguro - Fulano', '', modelos, 'tokio')).toBeNull()
  })
})

describe('reconhecer', () => {
  it('seguradora pelo domínio (inclusive subdomínio) e números do texto e do PDF', () => {
    const r = reconhecer(
      {
        remetente: 'naoresponda@emissao.portoseguro.com.br',
        assunto: 'Endosso nº 3 emitido',
        corpo: 'Prezado corretor, segue endosso da Apólice nº 0531.12.345678-9 do segurado.',
        textosPdf: ['Segurado: Transportes Silva Ltda CNPJ 11.222.333/0001-81 Placa ABC1D23'],
      },
      ctx,
    )
    expect(r).toMatchObject({
      categoria: 'endosso',
      seguradoraId: 'porto',
      seguradoraNome: 'Porto Seguro',
      apolices: ['531123456789'],
      endossos: ['3'],
      documentos: ['11222333000181'],
      placas: ['ABC1D23'],
    })
  })
  it('número de sinistro e data da ocorrência', () => {
    const r = reconhecer(
      {
        remetente: 'sinistros@tokiomarine.com.br',
        assunto: 'Abertura de sinistro',
        corpo: 'Sinistro: 2026-0098765 aberto. Data do sinistro: 03/12/2026. Apólice 77.889.900',
        textosPdf: [],
      },
      ctx,
    )
    expect(r.categoria).toBe('sinistro')
    expect(r.sinistros).toEqual(['20260098765'])
    expect(r.dataOcorrencia).toBe('2026-12-03')
    expect(r.apolices).toEqual(['77889900'])
  })
  it('tipo do endosso pelo texto', () => {
    const r = reconhecer(
      {
        remetente: 'x@portoseguro.com.br',
        assunto: 'Endosso de substituição de veículo',
        ...vazio,
      },
      ctx,
    )
    expect(r.tipoEndosso).toBe('substituicao_veiculo')
  })
  it('e-mail de cliente cadastrado e de colega da corretora', () => {
    expect(
      reconhecer({ remetente: 'JOAO@transportesilva.com.br', assunto: 'Documentos', ...vazio }, ctx)
        .clienteRemetenteId,
    ).toBe('cli-1')
    expect(
      reconhecer(
        { remetente: 'marco.tulio@uniforteseguros.com.br', assunto: 'Fw: apólice', ...vazio },
        ctx,
      ).interno,
    ).toBe(true)
  })
  it('CPF/CNPJ inválido não conta', () => {
    expect(
      reconhecer(
        {
          remetente: 'a@b.com',
          assunto: '',
          corpo: 'CPF 111.111.111-11 e 123.456.789-00',
          textosPdf: [],
        },
        ctx,
      ).documentos,
    ).toEqual([])
  })
  it('e-mail comum é descartado sem olhar anexos', () => {
    const r = reconhecer(
      {
        remetente: 'promo@loja.com',
        assunto: 'Black Friday',
        corpo: 'Ofertas imperdíveis',
        textosPdf: [],
      },
      ctx,
    )
    expect(valeOlhar(r)).toBe(false)
  })
  it('normaliza números como o banco', () => {
    expect(normalizarNumero('0531.12.345678-9')).toBe('531123456789')
    expect(normalizarNumero('ab-001')).toBe('AB001')
  })
})

describe('prospect a partir do e-mail (Módulo 39)', () => {
  const assunto = 'EFETIVAÇÃO SEGURO CARGA - RONALDO ZANONI FILHO ME'
  it('a razão social precisa estar no assunto', () => {
    expect(nomeBateComAssunto(['RONALDO ZANONI FILHO 03951234567'], assunto)).toBe(true)
    expect(nomeBateComAssunto(['MT SEGUROS LTDA'], assunto)).toBe(false)
    expect(nomeBateComAssunto(['ALLIANZ SEGUROS S.A.'], assunto)).toBe(false)
    expect(nomeBateComAssunto(['TRANSPORTES LTDA'], 'COTAÇÃO TRANSPORTES LTDA')).toBe(false)
    expect(
      nomeBateComAssunto(['X', 'TRANSCAPUXIN'], 'Atendimento UNIFORTE - TRANSCAPUXIN LTDA'),
    ).toBe(true)
  })
  it('etapa acompanha o e-mail', () => {
    expect(etapaDoEmail('cotacao', 'Atendimento UNIFORTE - ACME')).toBe('cotacao')
    expect(etapaDoEmail('cotacao', 'Proposta RCV - ACME')).toBe('proposta_enviada')
    expect(etapaDoEmail('cotacao', assunto)).toBe('negociacao')
    expect(etapaDoEmail('apolice_emitida', 'Apólice emitida - ACME')).toBe('negociacao')
  })
  it('"Apresentação dos seguros" é apólice emitida, não sinistro', () => {
    expect(
      detectarCategoria(
        'APRESENTAÇÃO SEGUROS RC-V - RONALDO ZANONI FILHO',
        'em caso de sinistro ligue',
        [],
        null,
      ),
    ).toBe('apolice_emitida')
    expect(detectarCategoria(assunto, '', [], null)).toBe('cotacao')
  })
})

describe('nome de pessoa no assunto (prospect PF, Módulo 41)', () => {
  it('acha o nome entre separadores', () => {
    expect(nomePessoaDoAssunto('COTAÇÃO SEGURO - ANA PAULA SOUZA')).toBe('ANA PAULA SOUZA')
    expect(nomePessoaDoAssunto('Orçamento de Renovação - EDSON PEREIRA LIMA')).toBe(
      'EDSON PEREIRA LIMA',
    )
    expect(nomePessoaDoAssunto('RES: Seguro auto | Carlos Roberto Capanema')).toBe(
      'Carlos Roberto Capanema',
    )
  })
  it('não confunde termos de seguro com nome', () => {
    expect(nomePessoaDoAssunto('COTAÇÃO SEGURO - VEICULOS - AZ LOG')).toBe(null)
    expect(nomePessoaDoAssunto('Seguro Residencial Porto')).toBe(null)
    expect(nomePessoaDoAssunto('ENC: Embarque esporadico SP x RS')).toBe(null)
    expect(nomePessoaDoAssunto('RE: investimentos na reforma e compra')).toBe(null)
    expect(nomePessoaDoAssunto('Curso Averbacao Claude')).toBe(null)
    expect(nomePessoaDoAssunto('EFETIVAÇÃO SEGURO CARGA - RONALDO ZANONI FILHO ME')).toBe(null)
  })
})
