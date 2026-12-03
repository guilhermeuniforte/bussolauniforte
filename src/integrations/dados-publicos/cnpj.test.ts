import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { deBrasilApi, deCnpjWs } from './cnpj-servidor'

describe('consulta de CNPJ', () => {
  it('lê a resposta da CNPJ.ws (com inscrição estadual e sócios)', () => {
    const d = deCnpjWs({
      razao_social: 'BANCO DO BRASIL SA',
      socios: [
        { nome: 'TARCIANA PAULA GOMES MEDEIROS', qualificacao_socio: { descricao: 'Presidente ' } },
      ],
      estabelecimento: {
        nome_fantasia: 'DIRECAO GERAL',
        situacao_cadastral: 'Ativa',
        data_inicio_atividade: '1966-08-01',
        tipo_logradouro: 'QUADRA',
        logradouro: 'SAUN QUADRA 5 BLOCO B',
        numero: 'SN',
        bairro: 'ASA NORTE',
        cep: '70040912',
        ddd1: '61',
        telefone1: '34939002',
        email: 'SECEX@BB.COM.BR',
        atividade_principal: {
          subclasse: '6422-1/00',
          descricao: 'Bancos múltiplos, com carteira comercial',
        },
        estado: { sigla: 'DF' },
        cidade: { nome: 'Brasília' },
        inscricoes_estaduais: [
          { inscricao_estadual: '0809427800174', ativo: true, estado: { sigla: 'DF' } },
        ],
      },
    })
    expect(d).toMatchObject({
      razaoSocial: 'BANCO DO BRASIL SA',
      cidade: 'Brasília',
      uf: 'DF',
      telefone: '6134939002',
      email: 'secex@bb.com.br',
      inscricaoEstadual: '0809427800174',
      dataAbertura: '1966-08-01',
      cnae: '6422-1/00 – Bancos múltiplos, com carteira comercial',
    })
    expect(d?.socios[0]).toEqual({
      nome: 'Tarciana Paula Gomes Medeiros',
      qualificacao: 'Presidente',
      tipo: 'pf',
      documento: null,
    })
  })

  it('empresa sócia vem com o CNPJ (holding)', () => {
    const d = deCnpjWs({
      razao_social: 'FULANO TRANSPORTES LTDA',
      socios: [
        {
          nome: 'CICLANO HOLDING LTDA',
          tipo: 'Pessoa Jurídica',
          cpf_cnpj_socio: '11222333000181',
          qualificacao_socio: { descricao: 'Sócio' },
        },
      ],
      estabelecimento: {},
    })
    expect(d?.socios[0]).toEqual({
      nome: 'CICLANO HOLDING LTDA',
      qualificacao: 'Sócio',
      tipo: 'pj',
      documento: '11222333000181',
    })
  })

  it('lê a resposta da BrasilAPI', () => {
    const d = deBrasilApi({
      razao_social: 'X LTDA',
      municipio: 'SAO PAULO',
      uf: 'sp',
      cnae_fiscal: 4930202,
      ddd_telefone_1: '1133334444',
    })
    expect(d).toMatchObject({
      razaoSocial: 'X LTDA',
      cidade: 'Sao Paulo',
      uf: 'SP',
      telefone: '1133334444',
    })
  })

  it('resposta sem razão social é descartada', () => {
    expect(deCnpjWs({})).toBeNull()
    expect(deBrasilApi({ message: 'erro' })).toBeNull()
  })
})
