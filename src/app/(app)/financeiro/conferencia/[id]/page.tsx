import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { ArrowLeft } from 'lucide-react'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { BotaoDesfazerImportacao } from '@/features/financeiro/componentes/botoes-admin'
import {
  LinhasImportacao,
  type LinhaConferencia,
} from '@/features/financeiro/componentes/linhas-importacao'
import { formatarDataHora, formatarMoeda } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Conferência' }

type Props = { params: Promise<{ id: string }> }

async function Conteudo({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase } = await contextoClientes()
  const [{ data: imp }, { data: linhas }] = await Promise.all([
    supabase
      .from('importacoes_comissao')
      .select(
        'id, arquivo_nome, total_linhas, casadas, divergentes, pendentes, valor_total, desfeita_em, criado_em, modelos_importacao(nome)',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('importacao_linhas')
      .select(
        'id, linha, numero_apolice, numero_endosso, parcela, valor, data_pagamento, cliente, status, observacao, comissoes(apolice_id, valor_corretora, apolices(clientes(nome)))',
      )
      .eq('importacao_id', id)
      .order('linha'),
  ])
  if (!imp) notFound()
  const dados: LinhaConferencia[] = (linhas ?? []).map((l) => ({
    id: l.id,
    linha: l.linha,
    numero_apolice: l.numero_apolice,
    numero_endosso: l.numero_endosso,
    parcela: l.parcela,
    valor: l.valor,
    data_pagamento: l.data_pagamento,
    cliente: l.cliente,
    status: l.status,
    observacao: l.observacao,
    comissao: l.comissoes
      ? {
          apolice_id: l.comissoes.apolice_id,
          esperado: l.comissoes.valor_corretora,
          cliente: l.comissoes.apolices?.clientes?.nome ?? '',
        }
      : null,
  }))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link
            href="/financeiro/conferencia"
            aria-label="Voltar"
            className="border-border hover:bg-muted mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full border"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h2 className="text-lg font-semibold">{imp.arquivo_nome}</h2>
            <p className="text-muted-foreground text-sm">
              {[
                imp.modelos_importacao?.nome,
                formatarDataHora(imp.criado_em),
                `${imp.total_linhas} linha(s)`,
                formatarMoeda(imp.valor_total),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        {!imp.desfeita_em && <BotaoDesfazerImportacao id={imp.id} />}
      </div>
      {imp.desfeita_em ? (
        <Alert tom="atencao">
          Importação desfeita em {formatarDataHora(imp.desfeita_em)}: nenhum recebimento dela está
          valendo.
        </Alert>
      ) : (
        <p className="text-sm">
          <strong>{imp.casadas}</strong> conferida(s) · <strong>{imp.divergentes}</strong> com
          diferença · <strong>{imp.pendentes}</strong> para revisar. As com diferença já contam como
          recebidas, com o valor do arquivo.
        </p>
      )}
      <LinhasImportacao linhas={dados} ativa={!imp.desfeita_em} />
    </div>
  )
}

export default function PaginaImportacao({ params }: Props) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo params={params} />
    </Suspense>
  )
}
