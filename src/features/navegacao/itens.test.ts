import { describe, expect, it } from 'vitest'
import { itemAtivo, SECOES_MENU, TODOS_ITENS } from './itens'

describe('menu', () => {
  it('tem todos os itens, agrupados por área (D138)', () => {
    expect(TODOS_ITENS.map((i) => i.rotulo)).toEqual([
      'Início',
      'Agenda',
      'Jarvis',
      'Clientes',
      'Aniversariantes',
      'Prospecções',
      'Renovações',
      'Metas',
      'Apólices',
      'Em andamento',
      'Sinistros',
      'Faturamento',
      'Consórcios',
      'Financeiro',
      'Relatórios',
      'Configurações',
    ])
  })

  it('Início, Clientes, Apólices, Renovações, Documentos e Configurações estão disponíveis no Módulo 15 (todos)', () => {
    const disponiveis = TODOS_ITENS.filter((i) => !i.emBreveModulo).map((i) => i.rotulo)
    expect(disponiveis).toEqual([
      'Início',
      'Agenda',
      'Jarvis',
      'Clientes',
      'Aniversariantes',
      'Prospecções',
      'Renovações',
      'Metas',
      'Apólices',
      'Em andamento',
      'Sinistros',
      'Faturamento',
      'Consórcios',
      'Financeiro',
      'Relatórios',
      'Configurações',
    ])
  })

  it('as seções são as áreas da tela inicial', () => {
    expect(SECOES_MENU.map((s) => s.titulo)).toEqual([
      'Meu dia',
      'Clientes',
      'Vendas',
      'Seguros',
      'Produtos Financeiros',
      'Gestão',
    ])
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

describe('Produtos Financeiros (Módulo 42)', () => {
  it('Consórcios fica ativo em toda a área (painel, cotas, comissões e ficha da cota)', () => {
    expect(itemAtivo('/credito/consorcios', '/credito/comissoes')).toBe(true)
    expect(itemAtivo('/credito/consorcios', '/credito/0000/editar')).toBe(true)
    expect(itemAtivo('/credito/consorcios', '/credito/consorcios/cotas')).toBe(true)
  })
})
