import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { motivoContemplacao, type CotaContemplacao } from '../contemplacao'

/** Painel dos consórcios (Módulo 42). */
export function PainelConsorcios({
  cotas,
  painel,
}: {
  cotas: CotaContemplacao[]
  painel: Record<string, number>
}) {
  const n = (k: string) => Number(painel[k] ?? 0)
  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-5">
        <div>
          <h2 className="font-semibold">Cotas mais próximas da contemplação</h2>
          <p className="text-muted-foreground text-sm">
            Primeiro as cotas com assembleia marcada (a mais próxima e o maior lance); depois pela
            parte do prazo já cumprida. Preencha a próxima assembleia e o lance na cota.
          </p>
        </div>
        {cotas.length === 0 ? (
          <EstadoVazio
            titulo="Nenhuma cota ativa"
            descricao="As cotas contratadas (ainda não contempladas) aparecem aqui."
          />
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-left">
                  <th className="px-2 py-2 font-medium">Cliente</th>
                  <th className="px-2 py-2 font-medium">Produto</th>
                  <th className="px-2 py-2 font-medium">Grupo / cota</th>
                  <th className="px-2 py-2 text-right font-medium">Carta</th>
                  <th className="px-2 py-2 font-medium">Prazo cumprido</th>
                  <th className="px-2 py-2 font-medium">Próxima assembleia</th>
                  <th className="px-2 py-2 text-right font-medium">Lance</th>
                </tr>
              </thead>
              <tbody>
                {cotas.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link href={`/credito/${c.id}`} className="font-medium hover:underline">
                        {c.cliente_nome}
                      </Link>
                      <p className="text-muted-foreground text-xs">{motivoContemplacao(c)}</p>
                    </td>
                    <td className="px-2 py-2">
                      {c.produto}
                      <p className="text-muted-foreground text-xs">{c.instituicao}</p>
                    </td>
                    <td className="px-2 py-2">
                      {c.grupo || c.cota ? `${c.grupo ?? '—'} / ${c.cota ?? '—'}` : '—'}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {c.valor_carta ? formatarMoeda(Number(c.valor_carta)) : '—'}
                    </td>
                    <td className="px-2 py-2">
                      {c.prazo_meses && c.meses_pagos !== null
                        ? `${Math.min(c.meses_pagos, c.prazo_meses)} de ${c.prazo_meses} meses (${String(c.percentual_prazo ?? 0).replace('.', ',')}%)`
                        : '—'}
                    </td>
                    <td className="px-2 py-2">
                      {c.proxima_assembleia ? formatarData(c.proxima_assembleia) : '—'}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {c.lance_percentual !== null
                        ? `${String(c.lance_percentual).replace('.', ',')}%`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <section aria-label="Números do mês" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoIndicador
          destaque
          rotulo="Cotas do mês"
          valor={n('cotas_mes')}
          detalhe={`${n('cotas_ativas')} cota(s) ativa(s) no total`}
          href="/credito/consorcios/cotas"
        />
        <CartaoIndicador
          rotulo="Comissão prevista do mês"
          valor={<ValorReais valor={n('comissao_prevista')} />}
          detalhe="Parte da corretora"
        />
        <CartaoIndicador
          rotulo="Comissão recebida no mês"
          valor={<ValorReais valor={n('comissao_recebida')} />}
          detalhe={
            n('comissao_atrasada')
              ? `${n('comissao_atrasada')} parte(s) de meses anteriores em aberto`
              : 'Nada em atraso'
          }
          href="/credito/comissoes"
        />
        <CartaoIndicador
          rotulo="Cotas do mês (R$)"
          valor={<ValorReais valor={n('valor_mes')} />}
          detalhe="Soma das cartas fechadas no mês"
        />
      </section>
    </div>
  )
}
