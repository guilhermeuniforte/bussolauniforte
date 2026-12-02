import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { CampoMascara } from './campo-mascara'
import { TabelaDados, type ColunaTabela } from './tabela-dados'

type Linha = { id: string; nome: string; premio: number }
const linhas: Linha[] = Array.from({ length: 12 }, (_, i) => ({
  id: String(i),
  nome: i === 3 ? 'José Ávila' : `Cliente ${String(i).padStart(2, '0')}`,
  premio: (i + 1) * 100,
}))
const colunas: ColunaTabela<Linha>[] = [
  { chave: 'nome', titulo: 'Nome', valor: (l) => l.nome, ordenavel: true },
  { chave: 'premio', titulo: 'Prêmio', valor: (l) => l.premio, ordenavel: true },
]

describe('TabelaDados', () => {
  it('pagina, busca sem acento e mostra o total', () => {
    render(<TabelaDados linhas={linhas} colunas={colunas} chaveLinha={(l) => l.id} porPagina={5} />)
    expect(screen.getByText('12 resultados')).toBeDefined()
    expect(screen.getByText('Página 1 de 3')).toBeDefined()

    fireEvent.change(screen.getByLabelText('Buscar na lista'), { target: { value: 'jose avila' } })
    expect(screen.getByText('1 resultado')).toBeDefined()
    const tabela = screen.getByRole('table')
    expect(within(tabela).getByText('José Ávila')).toBeDefined()
  })

  it('ordena ao clicar no cabeçalho e marca aria-sort', () => {
    render(<TabelaDados linhas={linhas} colunas={colunas} chaveLinha={(l) => l.id} porPagina={5} />)
    fireEvent.click(screen.getByRole('button', { name: /Prêmio/ }))
    fireEvent.click(screen.getByRole('button', { name: /Prêmio/ }))
    const cabecalho = screen.getByRole('columnheader', { name: /Prêmio/ })
    expect(cabecalho.getAttribute('aria-sort')).toBe('descending')
    const primeiraLinha = within(screen.getByRole('table')).getAllByRole('row')[1]
    expect(primeiraLinha.textContent).toContain('1200')
  })

  it('mostra o estado vazio quando nada casa com a busca', () => {
    render(<TabelaDados linhas={linhas} colunas={colunas} chaveLinha={(l) => l.id} />)
    fireEvent.change(screen.getByLabelText('Buscar na lista'), { target: { value: 'xyz' } })
    expect(screen.getByText('Nada encontrado')).toBeDefined()
  })
})

describe('CampoMascara', () => {
  it('formata enquanto digita', () => {
    render(<CampoMascara nome="doc" rotulo="CPF ou CNPJ" mascara="cpf-cnpj" />)
    const campo = screen.getByLabelText('CPF ou CNPJ') as HTMLInputElement
    fireEvent.change(campo, { target: { value: '52998224725' } })
    expect(campo.value).toBe('529.982.247-25')
    fireEvent.change(campo, { target: { value: '12abc34501de35' } })
    expect(campo.value).toBe('12.ABC.345/01DE-35')
  })

  it('mostra o erro ligado ao campo', () => {
    render(
      <CampoMascara nome="tel" rotulo="Telefone" mascara="telefone" erro="Telefone inválido." />,
    )
    const campo = screen.getByLabelText('Telefone')
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Telefone inválido.').id).toBe(campo.getAttribute('aria-describedby'))
  })
})
