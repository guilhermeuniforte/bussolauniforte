import { describe, expect, it } from 'vitest'
import { causaDeDesvio, lerAssuntoSinistroTransporte as ler } from './assunto-transporte'

describe('assunto de sinistro de transporte (Módulo 43)', () => {
  it('lê segurado, prejuízo, seguradora, número e Serra', () => {
    expect(
      ler(
        'RES: SINISTRO / EST. PREJUÍZO: R$ 124.211,72  / SEG.: ARIZONA LOGISTICA LTDA / VÍNCULO: AGREGADO / ALLIANZ: 323648514 / CAUSA: AVARIA / SERRA: 212578',
      ),
    ).toEqual({
      segurado: 'ARIZONA LOGISTICA LTDA',
      prejuizo: 124211.72,
      serra: '212578',
      seguradora: 'ALLIANZ',
      numeroSeguradora: '323648514',
      causa: 'AVARIA',
    })
  })
  it('Sompo com Nº e segurado por extenso', () => {
    const l = ler(
      'RES: Análise de Sinistro - SEGURADO: ALCANTARA EXPRESS TRANSPORTES RODOVIARIOS DE CARGAS LTDA / SOMPO SEGUROS Nº ST2611082268  / CAUSA: TOMBAMENTO',
    )
    expect(l?.segurado).toBe('ALCANTARA EXPRESS TRANSPORTES RODOVIARIOS DE CARGAS LTDA')
    expect(l?.seguradora).toBe('SOMPO')
    expect(l?.numeroSeguradora).toBe('ST2611082268')
  })
  it('padrão da Serra: Nº SERRA e Nº SEG.', () => {
    const l = ler(
      'ARIZONA / PROCESSO FINALIZADO ENVIADO A SEGURADORA / Nº SERRA: 212941 / Nº SEG.: 324011279 / CORRETOR: UNIFORTE',
    )
    expect(l?.serra).toBe('212941')
    expect(l?.numeroSeguradora).toBe('324011279')
  })
  it('Berkley sem número e Serra nº', () => {
    const l = ler(
      'RES: SINISTRO AVARIA 216789/26 - ESTIVAS NOVO PRADO  / SEG.: RODOSUL EXPRESS LTDA / EST. PREJUÍZO: R$ 50.000,00 /  SERRA nº: 216789 / BERKLEY',
    )
    expect(l).toMatchObject({
      segurado: 'RODOSUL EXPRESS LTDA',
      serra: '216789',
      prejuizo: 50000,
      seguradora: 'BERKLEY',
    })
  })
  it('não é sinistro', () => {
    expect(ler('Relatório Sinistros Transporte - 16.12.2026')).toBe(null)
    expect(causaDeDesvio('APROPRIAÇÃO INDÉBITA')).toBe(true)
    expect(causaDeDesvio('AVARIA')).toBe(false)
  })
})
