import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import {
  dividirComissao,
  FORMAS_PAGAMENTO,
  PAGAMENTO_COMISSAO,
  RECEBIMENTO_COMISSAO,
  TIPOS_APOLICE,
} from '../esquemas'

type Props = {
  apolice: {
    id: string
    cliente_id: string
    numero_apolice: string | null
    numero_proposta: string | null
    tipo: string
    inicio_vigencia: string
    fim_vigencia: string
    emitida_em: string | null
    cancelada_em: string | null
    premio_liquido: number
    iof: number
    percentual_iof: number | null
    outros_adicionais: number
    premio_total: number
    forma_pagamento: string | null
    comissao_recebimento: string
    comissao_pagamento: string
    qtd_parcelas: number
    percentual_comissao: number | null
    percentual_parceiro: number
    comissao_total: number
    observacoes: string | null
  }
  cliente: string
  seguradora: string
  ramo: string
  produto: string | null
  parceiro: string | null
  corretores: { id: string; nome: string; percentual: number }[]
  anterior: { id: string; numero: string } | null
  renovacao: { id: string; numero: string } | null
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{rotulo}</dt>
      <dd className="mt-0.5 text-sm break-words">{children || '—'}</dd>
    </div>
  )
}

const pct = (v: number | null) => (v === null ? 'em branco' : `${String(v).replace('.', ',')}%`)

export function ResumoApolice({
  apolice: a,
  cliente,
  seguradora,
  ramo,
  produto,
  parceiro,
  corretores,
  anterior,
  renovacao,
}: Props) {
  const divisao = dividirComissao(
    a.premio_liquido,
    a.percentual_comissao,
    a.percentual_parceiro,
    corretores.map((c) => ({ id: c.id, percentual: c.percentual })),
  )
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h2 className="mb-4 text-base font-semibold">Dados</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Dado rotulo="Cliente">
            <Link href={`/clientes/${a.cliente_id}`} className="text-azul-violeta hover:underline">
              {cliente}
            </Link>
          </Dado>
          <Dado rotulo="Seguradora">{seguradora}</Dado>
          <Dado rotulo="Ramo / produto">{[ramo, produto].filter(Boolean).join(' · ')}</Dado>
          <Dado rotulo="Nº da apólice">
            {a.numero_apolice ?? (a.numero_proposta ? null : 'Aguardando emissão')}
          </Dado>
          <Dado rotulo="Nº da proposta">{a.numero_proposta}</Dado>
          <Dado rotulo="Tipo">{TIPOS_APOLICE[a.tipo as keyof typeof TIPOS_APOLICE] ?? a.tipo}</Dado>
          <Dado rotulo="Vigência">
            {formatarData(a.inicio_vigencia)} a {formatarData(a.fim_vigencia)}
          </Dado>
          <Dado rotulo="Emissão">{a.emitida_em ? formatarData(a.emitida_em) : null}</Dado>
          {a.cancelada_em && <Dado rotulo="Cancelada em">{formatarData(a.cancelada_em)}</Dado>}
          {anterior && (
            <Dado rotulo="Renovação de">
              <Link href={`/apolices/${anterior.id}`} className="text-azul-violeta hover:underline">
                {anterior.numero}
              </Link>
            </Dado>
          )}
          {renovacao && (
            <Dado rotulo="Renovada por">
              <Link
                href={`/apolices/${renovacao.id}`}
                className="text-azul-violeta hover:underline"
              >
                {renovacao.numero}
              </Link>
            </Dado>
          )}
        </dl>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold">Prêmio</h2>
          <dl className="space-y-1.5 text-sm">
            {[
              ['Prêmio líquido', a.premio_liquido],
              [
                a.percentual_iof !== null
                  ? `IOF (${String(a.percentual_iof).replace('.', ',')}%)`
                  : 'IOF',
                a.iof,
              ],
              ['Outros adicionais', a.outros_adicionais],
            ].map(([r, v]) => (
              <div key={r as string} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{r}</dt>
                <dd className="tabular-nums">{formatarMoeda(v as number)}</dd>
              </div>
            ))}
            <div className="border-border flex justify-between gap-4 border-t pt-2 font-semibold">
              <dt>Prêmio total</dt>
              <dd className="tabular-nums">{formatarMoeda(a.premio_total)}</dd>
            </div>
            <p className="text-muted-foreground pt-1 text-xs">
              {[
                a.forma_pagamento
                  ? FORMAS_PAGAMENTO[a.forma_pagamento as keyof typeof FORMAS_PAGAMENTO]
                  : null,
                `${a.qtd_parcelas}x`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </dl>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold">Comissão</h2>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-4 font-semibold">
              <dt>Total ({pct(a.percentual_comissao)} do líquido)</dt>
              <dd className="tabular-nums">{formatarMoeda(a.comissao_total)}</dd>
            </div>
            <div className="text-muted-foreground flex justify-between gap-4">
              <dt>
                {parceiro ?? 'Parceiro'} ({pct(a.percentual_parceiro)})
              </dt>
              <dd className="tabular-nums">{formatarMoeda(divisao.parceiro)}</dd>
            </div>
            {corretores.map((c, i) => (
              <div key={c.id} className="text-muted-foreground flex justify-between gap-4">
                <dt>
                  {c.nome} ({pct(c.percentual)})
                </dt>
                <dd className="tabular-nums">{formatarMoeda(divisao.corretores[i]?.valor ?? 0)}</dd>
              </div>
            ))}
            <p className="text-muted-foreground pt-1 text-xs">
              {RECEBIMENTO_COMISSAO[a.comissao_recebimento as keyof typeof RECEBIMENTO_COMISSAO]} ·{' '}
              {PAGAMENTO_COMISSAO[a.comissao_pagamento as keyof typeof PAGAMENTO_COMISSAO]}
              <br />
              Calculada sobre o prêmio líquido (sem IOF). Prêmio e comissão nunca se misturam.
            </p>
          </dl>
        </Card>
      </div>
      {a.observacoes && (
        <Card className="p-5">
          <h2 className="mb-2 text-base font-semibold">Observações</h2>
          <p className="text-sm whitespace-pre-line">{a.observacoes}</p>
        </Card>
      )}
    </div>
  )
}
