import { describe, expect, it } from 'vitest'
import { ATALHOS_CELULAR, itemAtivo, SECOES_MENU, TODOS_ITENS } from './itens'

describe('menu', () => {
  it('tem todos os itens do plano, na ordem', () => {
    expect(TODOS_ITENS.map((i) => i.rotulo)).toEqual([
      'Início',
      'Clientes',
      'Apólices',
      'Renovações',
      'Crédito e Consórcio',
      'Financeiro',
      'Comercial',
      'Tarefas e Agenda',
      'Sinistros',
      'Documentos',
      'E-mails lidos',
      'Cadastros',
      'Metas',
      'Relatórios',
      'Jarvis',
      'Configurações',
    ])
  })

  it('Início, Clientes, Apólices, Renovações, Documentos, Cadastros e Configurações estão disponíveis no Módulo 15 (todos)', () => {
    const disponiveis = TODOS_ITENS.filter((i) => !i.emBreveModulo).map((i) => i.rotulo)
    expect(disponiveis).toEqual([
      'Início',
      'Clientes',
      'Apólices',
      'Renovações',
      'Crédito e Consórcio',
      'Financeiro',
      'Comercial',
      'Tarefas e Agenda',
      'Sinistros',
      'Documentos',
      'E-mails lidos',
      'Cadastros',
      'Metas',
      'Relatórios',
      'Jarvis',
      'Configurações',
    ])
  })

  it('os atalhos do celular existem no menu', () => {
    const hrefs = SECOES_MENU.flatMap((s) => s.itens).map((i) => i.href)
    ATALHOS_CELULAR.forEach((h) => expect(hrefs).toContain(h))
  })

  it('marca o item ativo pelo caminho', () => {
    expect(itemAtivo('/', '/')).toBe(true)
    expect(itemAtivo('/', '/clientes')).toBe(false)
    expect(itemAtivo('/clientes', '/clientes/123')).toBe(true)
    expect(itemAtivo('/clientes', '/clientes-x')).toBe(false)
  })
})
