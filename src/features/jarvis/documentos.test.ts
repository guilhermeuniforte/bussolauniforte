import { describe, expect, it } from 'vitest'
import {
  apolicesAtuais,
  comandoEscolha,
  interpretarPedidoDocumento as p,
  nivelNome,
  padraoSemAcento,
  ramoCorresponde,
} from './documentos'

const ID = '11111111-2222-4333-8444-555555555555'

describe('pedido de documento', () => {
  it('entende o exemplo do pedido e variações', () => {
    expect(p('Me envia a apolice do seguro auto do marcos afonso')).toEqual({
      documento: 'apolice',
      ramo: 'auto',
      termo: 'marcos afonso',
      palavraRamo: 'auto',
    })
    for (const frase of [
      'Me envia a apólice do seguro auto do Marcos Afonso',
      'manda a apólice do carro do Marcos Afonso',
      'me passa a apólice do automóvel do marcos afonso por favor',
      'preciso da apólice do auto do Marcos Afonso',
      'Quero a apólice atual do seguro do carro do Marcos Afonso',
      'cadê a apólice do auto do marcos afonso?',
      'apólice do auto do Marcos Afonso',
      'envie pra mim a apolice auto marcos afonso',
      'manda o pdf do seguro auto do Marcos Afonso',
      'manda o seguro do carro do Marcos Afonso',
      'compartilha a apólice do veículo do Marcos Afonso no whats',
    ]) {
      expect(p(frase), frase).toMatchObject({
        documento: 'apolice',
        ramo: 'auto',
        termo: 'marcos afonso',
      })
    }
  })

  it('entende outros ramos e pedidos sem ramo', () => {
    expect(p('apólice de vida da Tabitha')).toMatchObject({ ramo: 'vida', termo: 'tabitha' })
    expect(p('manda o seguro residencial do Carlos Capanema')).toMatchObject({
      documento: 'apolice',
      ramo: 'residencial',
      termo: 'carlos capanema',
    })
    expect(p('me envia a apólice de vida em grupo da Melbras')).toMatchObject({
      ramo: 'vida_grupo',
      termo: 'melbras',
    })
    expect(p('manda a apólice de RCTR-C da TCI')).toMatchObject({ ramo: 'rctr_c', termo: 'tci' })
    expect(p('preciso da apólice de transporte da TCI')).toMatchObject({
      ramo: 'transporte',
      termo: 'tci',
    })
    expect(p('pdf da apólice da TCI')).toMatchObject({ ramo: null, termo: 'tci' })
    expect(p('me manda a apólice do caminhão do José Otoni')).toMatchObject({
      ramo: 'caminhao',
      termo: 'jose otoni',
    })
  })

  it('entende boleto, proposta e endosso', () => {
    expect(p('manda o boleto da TRG')).toMatchObject({ documento: 'boleto', termo: 'trg' })
    expect(p('me envia a segunda via do boleto do auto do Marcos')).toMatchObject({
      documento: 'boleto',
      ramo: 'auto',
      termo: 'marcos',
    })
    expect(p('manda o boleto da parcela 3 do Marcos')).toMatchObject({
      documento: 'boleto',
      termo: 'marcos',
    })
    expect(p('preciso da proposta do carro da Tabitha')).toMatchObject({
      documento: 'proposta',
      ramo: 'auto',
      termo: 'tabitha',
    })
    expect(p('me manda o endosso da frota da Veloz')).toMatchObject({
      documento: 'endosso',
      ramo: 'frota',
      termo: 'veloz',
    })
  })

  it('não confunde com outros comandos', () => {
    expect(p('apólice 123456')).toBeNull()
    expect(p('Apólice 26010351000196')).toBeNull()
    expect(p('quando vence a apólice do Marcos?')).toBeNull()
    expect(p('renovação da apólice do Marcos')).toBeNull()
    expect(p('sinistro da apólice da TRG')).toBeNull()
    expect(p('qual o 0800 da apólice do Marcos')).toBeNull()
    expect(p('renovações desta semana')).toBeNull()
    expect(p('buscar cliente Transportes Silva')).toBeNull()
    expect(p('criar tarefa ligar para o João')).toBeNull()
    expect(p('manda a apólice')).toBeNull()
    expect(p('me envia o seguro')).toBeNull()
  })

  it('lê o comando dos botões de escolha', () => {
    const c = comandoEscolha({ documento: 'apolice', ramo: 'auto', clienteId: ID })
    expect(c).toBe(`#doc apolice c=${ID} r=auto`)
    expect(p(c)).toEqual({ documento: 'apolice', ramo: 'auto', termo: '', clienteId: ID })
    expect(p(comandoEscolha({ documento: 'boleto', apoliceId: ID }))).toMatchObject({
      documento: 'boleto',
      apoliceId: ID,
    })
    expect(p('#doc apolice c=nao-e-id')).toBeNull()
  })
})

describe('ramos', () => {
  it('liga a palavra ao nome do ramo no cadastro', () => {
    expect(ramoCorresponde('auto', 'Auto')).toBe(true)
    expect(ramoCorresponde('auto', 'Frota')).toBe(false)
    expect(ramoCorresponde('vida', 'Vida individual')).toBe(true)
    expect(ramoCorresponde('vida', 'Vida em grupo')).toBe(true)
    expect(ramoCorresponde('vida_grupo', 'Vida individual')).toBe(false)
    expect(ramoCorresponde('transporte', 'RCTR-C')).toBe(true)
    expect(ramoCorresponde('transporte', 'Transporte internacional')).toBe(true)
    expect(ramoCorresponde('transporte', 'RC ambiental')).toBe(false)
    expect(ramoCorresponde('caminhao', 'Caminhão')).toBe(true)
    expect(ramoCorresponde('garantia', 'Garantia aduaneira')).toBe(true)
    expect(ramoCorresponde(null, 'Qualquer')).toBe(true)
  })
})

describe('nomes', () => {
  it('compara sem acento e por partes do nome', () => {
    expect(nivelNome('marcos afonso', 'MARCOS AFONSO DE SOUZA')).toBe(2)
    expect(nivelNome('jose otoni', 'JOSÉ OTONI FERREIRA')).toBe(2)
    expect(nivelNome('marcos souza', 'Marcos Afonso de Souza')).toBe(2)
    expect(nivelNome('tci', 'TCI TRANSPORTES LTDA')).toBe(2)
    expect(nivelNome('trg', 'Transportadora X', 'TRG Logística')).toBe(2)
    expect(nivelNome('marcos', 'Ana Paula')).toBe(0)
    expect(nivelNome('arcos', 'Marcos')).toBe(1)
  })
  it('monta o padrão de busca que ignora acento', () => {
    expect(padraoSemAcento('jose otoni')).toBe('_t_n_')
    expect(padraoSemAcento('Marcos Afonso')).toBe('m_r__s')
    expect(padraoSemAcento('de')).toBeNull()
  })
})

describe('apólice atual', () => {
  const HOJE = '2026-12-22'
  const a = (id: string, inicio: string, fim: string, temArquivo = true) => ({
    id,
    inicio_vigencia: inicio,
    fim_vigencia: fim,
    temArquivo,
  })
  it('prefere a vigente', () => {
    const r = apolicesAtuais(
      [a('velha', '2024-01-01', '2025-01-01'), a('vig', '2026-01-01', '2027-01-01')],
      HOJE,
    )
    expect(r.map((x) => x.id)).toEqual(['vig'])
  })
  it('mantém duas vigentes para perguntar', () => {
    const r = apolicesAtuais(
      [a('c1', '2026-03-01', '2027-03-01'), a('c2', '2026-06-01', '2027-06-01')],
      HOJE,
    )
    expect(r).toHaveLength(2)
  })
  it('renovação sem arquivo não esconde a vigente com arquivo', () => {
    const r = apolicesAtuais(
      [a('vig', '2026-01-01', '2026-12-31'), a('nova', '2026-12-20', '2027-12-20', false)],
      HOJE,
    )
    expect(r.map((x) => x.id)).toEqual(['vig'])
  })
  it('sem vigente, fica a mais recente', () => {
    const r = apolicesAtuais(
      [a('v1', '2023-01-01', '2024-01-01'), a('v2', '2024-01-01', '2025-01-01')],
      HOJE,
    )
    expect(r.map((x) => x.id)).toEqual(['v2'])
  })
})
