import { describe, expect, it } from 'vitest'
import { itemAtivo, SECOES_MENU, TODOS_ITENS } from './itens'

describe('menu', () => {
  it('tem só as áreas que ficaram depois do Módulo 50 (D190), com Comissões do SAC (D191)', () => {
    expect(TODOS_ITENS.map((i) => i.rotulo)).toEqual([
      'Início',
      'Agenda',
      'Jarvis',
      'Clientes',
      'Aniversariantes',
      'Apólices',
      'Comissões',
      'Metas',
      'Configurações',
    ])
    expect(TODOS_ITENS.some((i) => i.emBreveModulo)).toBe(false)
  })

  it('as seções são as áreas da tela inicial', () => {
    expect(SECOES_MENU.map((s) => s.titulo)).toEqual(['Meu dia', 'Clientes', 'Seguros'])
  })

  it('marca o item ativo pelo caminho', () => {
    expect(itemAtivo('/', '/')).toBe(true)
    expect(itemAtivo('/', '/clientes')).toBe(false)
    expect(itemAtivo('/clientes', '/clientes/123')).toBe(true)
    expect(itemAtivo('/clientes', '/clientes-x')).toBe(false)
  })

  it('o item mais específico vence (Aniversariantes não acende Clientes)', () => {
    expect(itemAtivo('/clientes/aniversariantes', '/clientes/aniversariantes')).toBe(true)
    expect(itemAtivo('/clientes', '/clientes/aniversariantes')).toBe(false)
    expect(itemAtivo('/clientes', '/clientes/123')).toBe(true)
  })
})

describe('Cadastros dentro de Configurações', () => {
  it('as telas de cadastros acendem o item Configurações', () => {
    expect(itemAtivo('/configuracoes', '/cadastros/seguradoras')).toBe(true)
    expect(itemAtivo('/configuracoes', '/configuracoes/telefones')).toBe(true)
    expect(itemAtivo('/apolices', '/cadastros/ramos')).toBe(false)
  })
})
