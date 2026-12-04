'use client'

import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { formatarMoeda } from '@/lib/formatadores'
import { STATUS_COMISSAO, TOM_COMISSAO, type StatusComissao } from '../esquemas'
import { competenciaTexto } from './tabela-comissoes'

export type LinhaExtrato = {
  comissao_id: string
  corretor_id: string
  corretor: string
  competencia: string
  cliente_nome: string
  apolice_id: string | null
  operacao_id?: string | null
  numero_apolice: string | null
  seguradora: string
  ramo: string
  tipo: string
  origem: string
  valor_bruto: number
  percentual: number
  valor: number
  status: string
  data_recebimento: string | null
}

export function ExtratoCorretor({ linhas }: { linhas: LinhaExtrato[] }) {
  const porCorretor = new Map<
    string,
    { nome: string; previsto: number; recebido: number; qtd: number }
  >()
  for (const l of linhas) {
    const t = porCorretor.get(l.corretor_id) ?? {
      nome: l.corretor,
      previsto: 0,
      recebido: 0,
      qtd: 0,
    }
    t.previsto += l.valor
    if (l.status === 'recebida' || l.status === 'divergente') t.recebido += l.valor
    t.qtd++
    porCorretor.set(l.corretor_id, t)
  }
  const colunas: ColunaTabela<LinhaExtrato>[] = [
    { chave: 'corretor', titulo: 'Corretor', valor: (l) => l.corretor, ordenavel: true },
    {
      chave: 'competencia',
      titulo: 'Competência',
      valor: (l) => l.competencia,
      texto: (l) => competenciaTexto(l.competencia),
      ordenavel: true,
    },
    {
      chave: 'cliente',
      titulo: 'Cliente / apólice ou contrato',
      valor: (l) => l.cliente_nome,
      texto: (l) => `${l.cliente_nome} · ${l.numero_apolice ?? 's/ nº'} · ${l.seguradora}`,
      ordenavel: true,
      celula: (l) => (
        <Link
          href={l.apolice_id ? `/apolices/${l.apolice_id}` : `/credito/${l.operacao_id}`}
          className="hover:underline"
        >
          <span className="block">{l.cliente_nome}</span>
          <span className="text-muted-foreground block text-xs">
            {l.ramo} · {l.seguradora} · {l.numero_apolice ?? 's/ nº'}
          </span>
        </Link>
      ),
    },
    {
      chave: 'percentual',
      titulo: '% da comissão',
      valor: (l) => l.percentual,
      texto: (l) => `${String(l.percentual).replace('.', ',')}%`,
      alinhar: 'direita',
    },
    {
      chave: 'valor',
      titulo: 'Valor do corretor',
      valor: (l) => l.valor,
      texto: (l) => formatarMoeda(l.valor),
      alinhar: 'direita',
      ordenavel: true,
    },
    {
      chave: 'status',
      titulo: 'Situação',
      valor: (l) =>
        `${l.tipo === 'estorno' ? 'Estorno · ' : ''}${STATUS_COMISSAO[l.status as StatusComissao] ?? l.status}`,
      celula: (l) => (
        <Badge tom={TOM_COMISSAO[l.status as StatusComissao] ?? 'neutro'}>
          {l.tipo === 'estorno' ? 'Estorno · ' : ''}
          {STATUS_COMISSAO[l.status as StatusComissao] ?? l.status}
        </Badge>
      ),
    },
  ]
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[...porCorretor.entries()].map(([id, t]) => (
          <Card key={id} className="p-4">
            <p className="font-semibold">{t.nome}</p>
            <p className="text-muted-foreground text-xs">{t.qtd} lançamento(s)</p>
            <p className="mt-2 flex justify-between text-sm">
              <span>Previsto</span>
              <strong className="tabular-nums">{formatarMoeda(t.previsto)}</strong>
            </p>
            <p className="text-muted-foreground flex justify-between text-sm">
              <span>Já recebido pela corretora</span>
              <span className="tabular-nums">{formatarMoeda(t.recebido)}</span>
            </p>
          </Card>
        ))}
      </div>
      <TabelaDados
        linhas={linhas}
        colunas={colunas}
        chaveLinha={(l) => `${l.comissao_id}-${l.corretor_id}`}
        porPagina={50}
        buscaPlaceholder="Buscar cliente, apólice ou corretor…"
        nomeArquivo="extrato-corretor"
        tituloCartao={(l) => `${l.corretor} · ${formatarMoeda(l.valor)}`}
      />
    </div>
  )
}
