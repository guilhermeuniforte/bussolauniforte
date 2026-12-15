import { describe, expect, it } from 'vitest'
import { etapaAtual, etapaJornada, type EmailParaJornada } from './etapas'

const e = (x: Partial<EmailParaJornada>): EmailParaJornada => ({
  assunto: '',
  corpo: '',
  categoria: null,
  de: 'interno',
  paraCliente: false,
  anexos: [],
  ...x,
})

describe('etapas do fluxo do seguro pelo e-mail (Módulo 41)', () => {
  it('cotação solicitada e tratativa', () => {
    expect(
      etapaJornada(
        e({ assunto: 'Solicitação de Cotação - ALLE ALUMINIO LTDA', categoria: 'cotacao' }),
      ),
    ).toBe('cotacao_solicitada')
    expect(
      etapaJornada(
        e({ assunto: 'RES: Atendimento UNIFORTE - TRANSCAPUXIN LTDA', categoria: 'cotacao' }),
      ),
    ).toBe('tratativa')
  })
  it('propostas liberadas (interno) e apresentadas (ao cliente)', () => {
    const anexos = ['COTACAOSAC-00023382-PROPOSTA_ALLIANZ.pdf']
    expect(etapaJornada(e({ assunto: 'RE: Cotação RCTR-C', categoria: 'cotacao', anexos }))).toBe(
      'propostas_liberadas',
    )
    expect(etapaJornada(e({ assunto: 'Propostas RCTR-C', paraCliente: true, anexos }))).toBe(
      'propostas_apresentadas',
    )
  })
  it('fechamento pelo cliente e efetivação', () => {
    expect(
      etapaJornada(
        e({ assunto: 'RE: Propostas', de: 'externo', corpo: 'Pode fechar com a Allianz.' }),
      ),
    ).toBe('fechado')
    expect(
      etapaJornada(
        e({ assunto: 'EFETIVAÇÃO SEGURO CARGA - RONALDO ZANONI FILHO ME', categoria: 'cotacao' }),
      ),
    ).toBe('efetivada')
  })
  it('emitida, enviada ao segurado e averbação', () => {
    expect(
      etapaJornada(
        e({
          assunto: 'APÓLICE EMITIDA RC-DC - ACME',
          de: 'seguradora',
          categoria: 'apolice_emitida',
        }),
      ),
    ).toBe('emitida')
    expect(
      etapaJornada(e({ assunto: 'APRESENTAÇÃO SEGUROS RC-V - ACME', paraCliente: true })),
    ).toBe('enviada_segurado')
    expect(etapaJornada(e({ assunto: 'Averbações de dezembro - ACME', de: 'externo' }))).toBe(
      'averbando',
    )
  })
  it('etapa atual: a mais avançada; depois da efetivação, aguardando emissão', () => {
    expect(etapaAtual(['cotacao_solicitada', 'efetivada']).rotulo).toBe('Aguardando emissão')
    expect(etapaAtual(['fatura', 'cotacao_solicitada']).rotulo).toBe('Fatura gerada')
    expect(etapaAtual([]).etapa).toBe(null)
  })
})
