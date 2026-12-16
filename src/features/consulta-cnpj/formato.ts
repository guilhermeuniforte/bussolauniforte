import type { DadosCnpj } from '@/integrations/dados-publicos/brasilapi'

// Consulta CNPJ do Início (Módulo 44): como os dados aparecem na janela e no PDF. Funções puras.

export const formatarCnpj = (c: string) =>
  c.replace(/^(\w{2})(\w{3})(\w{3})(\w{4})(\d{2})$/, '$1.$2.$3/$4-$5')

const telefone = (t: string) =>
  t.length === 11
    ? t.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
    : t.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3')

const data = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

export type Secao = { titulo: string; linhas: { rotulo: string; valor: string }[] }

/** Seções da consulta, na ordem do comprovante da Receita. Linhas vazias ficam de fora. */
export function secoesConsulta(cnpj: string, d: DadosCnpj): Secao[] {
  const endereco = [
    [d.logradouro, d.numero].filter(Boolean).join(', '),
    d.complemento,
    d.bairro,
    [d.cidade, d.uf].filter(Boolean).join('/'),
    d.cep ? `CEP ${d.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2')}` : '',
  ]
    .filter(Boolean)
    .join(' – ')
  const limpar = (linhas: { rotulo: string; valor: string }[]) => linhas.filter((l) => l.valor)
  return [
    {
      titulo: 'Identificação',
      linhas: limpar([
        { rotulo: 'CNPJ', valor: formatarCnpj(cnpj) },
        { rotulo: 'Razão social', valor: d.razaoSocial },
        { rotulo: 'Nome fantasia', valor: d.nomeFantasia },
        { rotulo: 'Situação cadastral', valor: d.situacao },
        { rotulo: 'Data de abertura', valor: data(d.dataAbertura) },
        { rotulo: 'Natureza jurídica', valor: d.naturezaJuridica ?? '' },
        { rotulo: 'Porte', valor: d.porte ?? '' },
        {
          rotulo: 'Capital social',
          valor: d.capitalSocial
            ? d.capitalSocial.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
            : '',
        },
        { rotulo: 'Inscrição estadual', valor: d.inscricaoEstadual || 'Não informada na consulta' },
      ]),
    },
    {
      titulo: 'Atividades',
      linhas: limpar([
        { rotulo: 'CNAE principal', valor: d.cnae },
        ...(d.cnaesSecundarios ?? []).map((c, i) => ({
          rotulo: i === 0 ? 'CNAEs secundários' : '',
          valor: c,
        })),
      ]),
    },
    {
      titulo: 'Endereço e contato',
      linhas: limpar([
        { rotulo: 'Endereço', valor: endereco },
        { rotulo: 'Telefone', valor: d.telefone ? telefone(d.telefone) : '' },
        { rotulo: 'E-mail', valor: d.email },
      ]),
    },
    {
      titulo: 'Quadro de sócios',
      linhas: d.socios.length
        ? d.socios.map((s) => ({ rotulo: s.qualificacao || 'Sócio', valor: s.nome }))
        : [{ rotulo: 'Sócios', valor: 'Não informado na consulta' }],
    },
  ].filter((s) => s.linhas.length)
}
