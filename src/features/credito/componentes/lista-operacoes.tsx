'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { ETAPAS_OPERACAO, MODALIDADES, TOM_ETAPA_OPERACAO, type EtapaOperacao } from '../esquemas'

export type LinhaOperacao = {
  id: string
  cliente_id: string
  cliente_nome: string
  produto: string
  modalidade: string
  instituicao: string
  etapa: string
  valor_carta: number | null
  valor_liberado: number | null
  valor_solicitado: number | null
  base_comissao: string
  percentual_comissao: number | null
  comissao_total: number
  comissao_recebida: number
  numero_contrato: string | null
  grupo: string | null
  cota: string | null
  data_contratacao: string | null
  criado_em: string
  corretores: { id: string; nome: string; percentual: number }[]
}

const valorPrincipal = (o: LinhaOperacao) =>
  o.modalidade === 'consorcio' ? o.valor_carta : (o.valor_liberado ?? o.valor_solicitado)
const nomeModalidade = (m: string) => MODALIDADES[m as keyof typeof MODALIDADES] ?? m
const nomeEtapa = (e: string) => ETAPAS_OPERACAO[e as EtapaOperacao] ?? e

export function ListaOperacoes({
  linhas,
  nomeArquivo = 'operacoes',
}: {
  linhas: LinhaOperacao[]
  nomeArquivo?: string
}) {
  const router = useRouter()
  const colunas: ColunaTabela<LinhaOperacao>[] = [
    {
      chave: 'cliente',
      titulo: 'Cliente / produto',
      valor: (o) => o.cliente_nome,
      texto: (o) => `${o.cliente_nome} · ${o.produto} · ${o.instituicao}`,
      ordenavel: true,
      celula: (o) => (
        <Link
          href={`/credito/${o.id}`}
          className="hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="block font-medium">{o.cliente_nome}</span>
          <span className="text-muted-foreground block text-xs">
            {o.produto} · {o.instituicao}
            {o.grupo || o.cota ? ` · grupo ${o.grupo ?? '—'} / cota ${o.cota ?? '—'}` : ''}
            {o.numero_contrato ? ` · contrato ${o.numero_contrato}` : ''}
          </span>
        </Link>
      ),
    },
    {
      chave: 'modalidade',
      titulo: 'Modalidade',
      valor: (o) => nomeModalidade(o.modalidade),
      ordenavel: true,
      ocultarNoCelular: true,
    },
    {
      chave: 'etapa',
      titulo: 'Etapa',
      valor: (o) => nomeEtapa(o.etapa),
      ordenavel: true,
      celula: (o) => (
        <Badge tom={TOM_ETAPA_OPERACAO[o.etapa as EtapaOperacao] ?? 'neutro'}>
          {nomeEtapa(o.etapa)}
        </Badge>
      ),
    },
    {
      chave: 'valor',
      titulo: 'Valor',
      valor: (o) => valorPrincipal(o) ?? 0,
      texto: (o) => (valorPrincipal(o) ? formatarMoeda(valorPrincipal(o)!) : '—'),
      ordenavel: true,
      alinhar: 'direita',
    },
    {
      chave: 'comissao',
      titulo: 'Comissão (corretora)',
      valor: (o) => o.comissao_total,
      texto: (o) => (o.comissao_total ? formatarMoeda(o.comissao_total) : '—'),
      celula: (o) =>
        o.comissao_total ? (
          <span className="tabular-nums">
            {formatarMoeda(o.comissao_total)}
            {o.comissao_recebida > 0 && (
              <span className="text-muted-foreground block text-xs">
                recebido {formatarMoeda(o.comissao_recebida)}
              </span>
            )}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      ordenavel: true,
      alinhar: 'direita',
    },
    {
      chave: 'corretores',
      titulo: 'Corretor',
      valor: (o) => o.corretores.map((c) => c.nome).join(', '),
      ocultarNoCelular: true,
    },
    {
      chave: 'data',
      titulo: 'Contratação',
      valor: (o) => o.data_contratacao ?? '',
      texto: (o) => (o.data_contratacao ? formatarData(o.data_contratacao) : '—'),
      ordenavel: true,
      ocultarNoCelular: true,
    },
  ]
  const opcoes = (f: (o: LinhaOperacao) => string) =>
    [...new Set(linhas.map(f))].sort().map((v) => ({ valor: v, rotulo: v }))

  return (
    <TabelaDados
      linhas={linhas}
      colunas={colunas}
      chaveLinha={(o) => o.id}
      porPagina={20}
      buscaPlaceholder="Buscar cliente, contrato ou grupo/cota…"
      nomeArquivo={nomeArquivo}
      tituloCartao={(o) => o.cliente_nome}
      aoClicarLinha={(o) => router.push(`/credito/${o.id}`)}
      filtros={[
        { chave: 'etapa', titulo: 'Etapa', opcoes: opcoes((o) => nomeEtapa(o.etapa)) },
        {
          chave: 'modalidade',
          titulo: 'Modalidade',
          opcoes: opcoes((o) => nomeModalidade(o.modalidade)),
        },
      ]}
      vazio={<p className="text-muted-foreground py-6 text-center text-sm">Nenhuma operação.</p>}
    />
  )
}
