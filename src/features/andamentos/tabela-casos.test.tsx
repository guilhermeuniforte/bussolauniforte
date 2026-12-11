import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TabelaCasos, type LinhaCaso } from './componentes/tabela-casos'

const linha = (id: string, cliente: string, status: LinhaCaso['status']): LinhaCaso => ({
  id,
  cliente,
  semCliente: false,
  descricao: 'Renovação RCTR-C 5400064450',
  detalhe: 'Proposta enviada',
  solicitante: 'Marco',
  quando: 'hoje',
  status,
  busca: `${cliente} Renovação RCTR-C 5400064450`,
})

describe('Em andamento — lista (Módulo 29C)', () => {
  it('mostra cliente, quem pediu e status, e filtra pela busca sem acento', () => {
    render(
      <TabelaCasos
        linhas={[
          linha('1', 'MELBRAS Importadora', { rotulo: 'Em andamento', tom: 'destaque' }),
          linha('2', 'Transcapuxin', { rotulo: 'Aguard. retorno', tom: 'atencao' }),
        ]}
        janelas={{ '1': <p>Histórico 1</p>, '2': <p>Histórico 2</p> }}
      />,
    )
    expect(screen.getByText('MELBRAS Importadora')).toBeDefined()
    expect(screen.getByText('Aguard. retorno')).toBeDefined()
    fireEvent.change(screen.getByLabelText('Buscar nos casos'), {
      target: { value: 'transcapúxin' },
    })
    expect(screen.queryByText('MELBRAS Importadora')).toBeNull()
    expect(screen.getByText('Transcapuxin')).toBeDefined()
  })

  it('clicar no caso abre a janela com o histórico', () => {
    render(
      <TabelaCasos
        linhas={[linha('1', 'MELBRAS Importadora', { rotulo: 'Em andamento', tom: 'destaque' })]}
        janelas={{ '1': <p>Histórico 1</p> }}
      />,
    )
    fireEvent.click(screen.getByText('MELBRAS Importadora'))
    expect(screen.getByText('Histórico 1')).toBeDefined()
  })
})
