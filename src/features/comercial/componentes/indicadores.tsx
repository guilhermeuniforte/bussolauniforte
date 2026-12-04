import { Card } from '@/components/ui/card'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { EstadoVazio } from '@/components/padroes/estados'
import {
  ETAPAS_FUNIL,
  MOTIVOS_PERDA_OPORTUNIDADE,
  type EtapaFunil,
  type MotivoPerdaOportunidade,
} from '../esquemas'

type Grupo = {
  nome: string
  total: number
  ganhas: number
  perdidas: number
  conversao: number | null
}
export type DadosIndicadores = {
  total: number
  abertas: number
  ganhas: number
  perdidas: number
  valor_aberto: number
  valor_ponderado: number
  valor_ganho: number
  conversao: number | null
  dias_fechamento: number | null
  por_etapa: { etapa: string; qtd: number }[]
  por_corretor: Grupo[]
  por_ramo: Grupo[]
  motivos: { motivo: string; qtd: number }[]
  cotacoes_vencendo: number
}

const pct = (v: number | null) => (v === null ? '—' : `${String(v).replace('.', ',')}%`)

function TabelaGrupo({ titulo, linhas }: { titulo: string; linhas: Grupo[] }) {
  return (
    <Card className="overflow-hidden p-0">
      <h2 className="px-5 pt-4 pb-2 font-semibold">{titulo}</h2>
      {linhas.length === 0 ? (
        <p className="text-muted-foreground px-5 pb-4 text-sm">Sem dados no período.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-xs">
              <tr className="border-border border-b">
                <th scope="col" className="px-5 py-2 text-left font-medium">
                  Nome
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Criadas
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Ganhas
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Perdidas
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium">
                  Conversão
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {linhas.map((l) => (
                <tr key={l.nome}>
                  <td className="px-5 py-2">{l.nome}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{l.total}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{l.ganhas}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{l.perdidas}</td>
                  <td className="px-5 py-2 text-right tabular-nums">{pct(l.conversao)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

export function IndicadoresComercial({ d }: { d: DadosIndicadores }) {
  if (d.total === 0)
    return (
      <EstadoVazio
        titulo="Nenhuma oportunidade criada no período"
        descricao="Os indicadores contam as oportunidades criadas no período escolhido (renovações ficam no painel de Renovações)."
      />
    )
  const topo = Math.max(1, ...d.por_etapa.map((e) => e.qtd))
  return (
    <div className="space-y-6">
      <section aria-label="Resumo" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoIndicador
          destaque
          rotulo="Oportunidades criadas"
          valor={d.total}
          detalhe={`${d.abertas} em aberto · ${d.ganhas} ganha(s) · ${d.perdidas} perdida(s)`}
        />
        <CartaoIndicador
          rotulo="Taxa de conversão"
          valor={pct(d.conversao)}
          detalhe="Ganhas sobre as concluídas"
        />
        <CartaoIndicador
          rotulo="Prêmio ganho (estimado)"
          valor={<ValorReais valor={Number(d.valor_ganho)} />}
          detalhe={
            d.dias_fechamento !== null
              ? `Fecha em ${String(d.dias_fechamento).replace('.', ',')} dias, em média`
              : undefined
          }
        />
        <CartaoIndicador
          rotulo="Em aberto, ponderado"
          valor={<ValorReais valor={Number(d.valor_ponderado)} />}
          detalhe={`Sem ponderar: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(d.valor_aberto))}`}
        />
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Até onde as oportunidades chegaram</h2>
          <p className="text-muted-foreground mb-4 text-sm">
            Quantas passaram por cada etapa (conversão entre etapas).
          </p>
          <ol className="space-y-2">
            {d.por_etapa.map((e, i) => {
              const anterior = i > 0 ? d.por_etapa[i - 1].qtd : null
              const taxa = anterior ? Math.round((100 * e.qtd) / anterior) : null
              return (
                <li
                  key={e.etapa}
                  className="grid grid-cols-[8rem_1fr_4.5rem] items-center gap-3 text-sm"
                >
                  <span>{ETAPAS_FUNIL[e.etapa as EtapaFunil] ?? e.etapa}</span>
                  <span className="bg-muted h-6 overflow-hidden rounded-full">
                    <span
                      className="block h-full rounded-full bg-[var(--menu-ativo)]"
                      style={{ width: `${(100 * e.qtd) / topo}%` }}
                    />
                  </span>
                  <span className="text-right tabular-nums">
                    {e.qtd}
                    {taxa !== null && (
                      <span className="text-muted-foreground text-xs"> · {taxa}%</span>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Motivos de perda</h2>
          {d.motivos.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhuma perda no período.</p>
          ) : (
            <ul className="divide-border divide-y text-sm">
              {d.motivos.map((m) => (
                <li key={m.motivo} className="flex justify-between py-2">
                  <span>
                    {MOTIVOS_PERDA_OPORTUNIDADE[m.motivo as MotivoPerdaOportunidade] ?? m.motivo}
                  </span>
                  <span className="tabular-nums">{m.qtd}</span>
                </li>
              ))}
            </ul>
          )}
          {d.cotacoes_vencendo > 0 && (
            <p className="text-status-atencao mt-4 text-sm">
              {d.cotacoes_vencendo} cotação(ões) vencem nos próximos 3 dias.
            </p>
          )}
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <TabelaGrupo titulo="Por corretor" linhas={d.por_corretor} />
        <TabelaGrupo titulo="Por ramo" linhas={d.por_ramo} />
      </div>
    </div>
  )
}
