import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./acoes', () => ({
  consultarRegra: vi.fn(async () => ({
    percentualComissao: 25,
    percentualParceiro: 40,
    percentualCorretores: 60,
    regraComissaoId: 'a',
    regraParceiroId: 'b',
  })),
  excluirCadastro: vi.fn(),
  salvarCadastro: vi.fn(),
}))

import { SimuladorComissao } from './componentes/comissoes'

const corretores = [
  { id: 'g', nome: 'Guilherme' },
  { id: 'f', nome: 'Francisco' },
  { id: 'm', nome: 'Marco Túlio' },
]

describe('simulador de comissão', () => {
  it('usa a regra e divide entre a Uniforte e dois corretores', async () => {
    render(
      <SimuladorComissao
        seguradoras={[{ id: 's', nome: 'Porto Seguro' }]}
        ramos={[{ id: 'r', nome: 'Automóvel' }]}
        corretores={corretores}
      />,
    )
    fireEvent.change(screen.getByLabelText('Seguradora'), { target: { value: 's' } })
    fireEvent.change(screen.getByLabelText('Ramo'), { target: { value: 'r' } })
    const valor = (rotulo: string) => (screen.getByLabelText(rotulo) as HTMLInputElement).value
    await waitFor(() => expect(valor('Comissão da seguradora (%)')).toBe('25'))
    expect(valor('Parte da Uniforte (%)')).toBe('40')

    fireEvent.change(screen.getByLabelText('Prêmio líquido'), { target: { value: '1000000' } })
    fireEvent.click(screen.getByRole('button', { name: /Adicionar corretor/ }))
    fireEvent.click(screen.getByRole('button', { name: /Dividir igualmente/ }))

    expect(screen.getByText('R$ 2.500,00')).toBeTruthy()
    expect(screen.getByText('R$ 1.000,00')).toBeTruthy()
    expect(screen.getByText('R$ 1.500,00')).toBeTruthy()
    expect(screen.getAllByText('R$ 750,00')).toHaveLength(2)
    expect(screen.getByText('Guilherme (50%)')).toBeTruthy()
    expect(screen.getByText('Francisco (50%)')).toBeTruthy()
  })

  it('avisa quando os percentuais dos corretores não somam 100%', () => {
    render(<SimuladorComissao seguradoras={[]} ramos={[]} corretores={corretores} />)
    fireEvent.change(screen.getByLabelText('% da parte'), { target: { value: '80' } })
    expect(screen.getByText(/somam 80%/)).toBeTruthy()
  })
})
