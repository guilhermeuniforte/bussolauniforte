'use client'

import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { STATUS_COMISSAO_CREDITO, TOM_COMISSAO_CREDITO } from '../esquemas'
import { AcoesComissaoCredito, type LinhaComissaoCredito } from './ficha-operacao'

export type LinhaComissaoLista = LinhaComissaoCredito & {
  operacoes_financeiras: {
    id: string
    numero_contrato: string | null
    grupo: string | null
    cota: string | null
    clientes: { id: string; nome: string } | null
    produtos_financeiros: { nome: string; instituicoes_financeiras: { nome: string } | null } | null
  } | null
}

const competencia = (d: string) => `${d.slice(5, 7)}/${d.slice(0, 4)}`
const nomeStatus = (s: string) =>
  STATUS_COMISSAO_CREDITO[s as keyof typeof STATUS_COMISSAO_CREDITO] ?? s

export function TabelaComissoesCredito({ linhas }: { linhas: LinhaComissaoLista[] }) {
  const colunas: ColunaTabela<LinhaComissaoLista>[] = [
    {
      chave: 'competencia',
      titulo: 'Mês',
      valor: (c) => c.competencia,
      texto: (c) => competencia(c.competencia),
      ordenavel: true,
    },
    {
      chave: 'cliente',
      titulo: 'Cliente / operação',
      valor: (c) => c.operacoes_financeiras?.clientes?.nome ?? '',
      texto: (c) =>
        `${c.operacoes_financeiras?.clientes?.nome ?? ''} · ${c.operacoes_financeiras?.produtos_financeiros?.nome ?? ''} · ${c.operacoes_financeiras?.produtos_financeiros?.instituicoes_financeiras?.nome ?? ''}`,
      ordenavel: true,
      celula: (c) => (
        <Link href={`/credito/${c.operacoes_financeiras?.id}`} className="hover:underline">
          <span className="block">{c.operacoes_financeiras?.clientes?.nome}</span>
          <span className="text-muted-foreground block text-xs">
            {c.operacoes_financeiras?.produtos_financeiros?.nome} ·{' '}
            {c.operacoes_financeiras?.produtos_financeiros?.instituicoes_financeiras?.nome}
            {` · parte ${c.numero}`}
          </span>
        </Link>
      ),
    },
    {
      chave: 'corretores',
      titulo: 'Corretores',
      valor: (c) => c.comissao_credito_corretores.map((r) => r.perfis?.nome ?? '').join(', '),
      texto: (c) =>
        c.comissao_credito_corretores
          .map((r) => `${r.perfis?.nome.split(' ')[0] ?? ''} ${formatarMoeda(r.valor)}`)
          .join(' · '),
      ocultarNoCelular: true,
    },
    {
      chave: 'valor',
      titulo: 'Corretora',
      valor: (c) => c.valor_corretora,
      texto: (c) => formatarMoeda(c.valor_corretora),
      ordenavel: true,
      alinhar: 'direita',
    },
    {
      chave: 'recebido',
      titulo: 'Recebido',
      valor: (c) => c.valor_recebido ?? 0,
      texto: (c) =>
        c.valor_recebido !== null
          ? `${formatarMoeda(c.valor_recebido)}${c.data_recebimento ? ` em ${formatarData(c.data_recebimento)}` : ''}`
          : '—',
      alinhar: 'direita',
      ocultarNoCelular: true,
    },
    {
      chave: 'status',
      titulo: 'Situação',
      valor: (c) => nomeStatus(c.status),
      celula: (c) => (
        <Badge
          tom={TOM_COMISSAO_CREDITO[c.status as keyof typeof TOM_COMISSAO_CREDITO] ?? 'neutro'}
        >
          {nomeStatus(c.status)}
        </Badge>
      ),
    },
    {
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      texto: () => '',
      celula: (c) => <AcoesComissaoCredito c={c} />,
    },
  ]
  return (
    <TabelaDados
      linhas={linhas}
      colunas={colunas}
      chaveLinha={(c) => c.id}
      porPagina={30}
      buscaPlaceholder="Buscar cliente ou produto…"
      nomeArquivo="comissoes-credito"
      tituloCartao={(c) => `${competencia(c.competencia)} · ${formatarMoeda(c.valor_corretora)}`}
      vazio={
        <p className="text-muted-foreground py-6 text-center text-sm">
          Nenhuma comissão neste filtro.
        </p>
      }
    />
  )
}
