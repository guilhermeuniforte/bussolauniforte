import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'

vi.mock('./acoes', () => ({ anotarRenovacao: vi.fn(), mudarEtapa: vi.fn() }))

import { Renovacoes90Dias, type LinhaRenovacao90 } from './componentes/renovacoes-90-dias'

const base: LinhaRenovacao90 = {
  apolice_id: '20000000-0000-4000-8000-000000000001',
  renovacao_id: '30000000-0000-4000-8000-000000000001',
  cliente_id: '10000000-0000-4000-8000-000000000001',
  cliente_nome: 'Transportes Alfa',
  ramo: 'RCTR-C',
  seguradora: 'Sura',
  numero_apolice: '5501',
  fim_vigencia: '2026-12-11',
  dias: 0,
  premio_total: 1200,
  etapa: 'em_cotacao',
  corretores: 'Marco Túlio',
  movimentos: 1,
  ultimo_resumo: 'E-mail da seguradora com a renovação',
  eventos: [
    { id: 'm1', quando: '2026-12-10T13:00:00Z', titulo: 'E-mail da seguradora com a renovação' },
  ],
}

describe('Renovações — próximos 90 dias', () => {
  it('mostra um bloco por apólice com etapa, prazo e histórico', () => {
    render(
      <Renovacoes90Dias
        linhas={[
          base,
          {
            ...base,
            apolice_id: '20000000-0000-4000-8000-000000000002',
            cliente_nome: 'Beta Ltda',
            dias: 40,
            etapa: 'a_iniciar',
            movimentos: 0,
            ultimo_resumo: null,
            eventos: [],
          },
        ]}
      />,
    )
    const lista = screen.getByRole('list', { name: 'Renovações dos próximos 90 dias' })
    const blocos = within(lista)
      .getAllByRole('listitem')
      .filter((li) => li.parentElement === lista)
    expect(blocos).toHaveLength(2)
    expect(blocos[0].textContent).toContain('Transportes Alfa')
    expect(blocos[0].textContent).toContain('Vence hoje')
    expect(blocos[1].textContent).toContain('Vence em 40 dias')
    expect(screen.getAllByText('Em cotação').length).toBeGreaterThan(0)
    expect(screen.getByText('Ainda sem e-mails ou anotações sobre esta renovação.')).toBeDefined()
    expect(screen.getAllByLabelText('Anotar andamento')).toHaveLength(2)
  })

  it('avisa quando nada vence', () => {
    render(<Renovacoes90Dias linhas={[]} />)
    expect(screen.getByText('Nada vence nos próximos 90 dias')).toBeDefined()
  })
})
