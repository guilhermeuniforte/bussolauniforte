import { Card } from '@/components/ui/card'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { formatarMoeda } from '@/lib/formatadores'

type Linha = { rotulo: string; valor: number; detalhe?: string }

function Tabela({ titulo, linhas, vazio }: { titulo: string; linhas: Linha[]; vazio: string }) {
  const total = linhas.reduce((s, l) => s + l.valor, 0)
  return (
    <Card className="space-y-3 p-5">
      <h3 className="font-semibold">{titulo}</h3>
      {linhas.length === 0 ? (
        <p className="text-muted-foreground text-sm">{vazio}</p>
      ) : (
        <ul className="space-y-2">
          {linhas.map((l) => (
            <li key={l.rotulo} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>
                  {l.rotulo}
                  {l.detalhe && <span className="text-muted-foreground"> · {l.detalhe}</span>}
                </span>
                <span className="font-medium tabular-nums">{formatarMoeda(l.valor)}</span>
              </div>
              <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                <div
                  className="bg-estrutura h-full"
                  style={{ width: `${total > 0 ? Math.round((l.valor / total) * 100) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotuloMes = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`

/** Análise das comissões recebidas dos consórcios e da distribuição entre os corretores (Módulo 42). */
export function AnaliseComissoesConsorcio({
  analise,
  periodo,
}: {
  analise: Record<string, unknown>
  periodo: string
}) {
  const n = (k: string) => Number(analise[k] ?? 0)
  const lista = <T,>(k: string) => (Array.isArray(analise[k]) ? (analise[k] as T[]) : [])
  const corretores = lista<{ corretor: string; valor: number; comissoes: number }>('por_corretor')
  const instituicoes = lista<{ instituicao: string; valor: number }>('por_instituicao')
  const meses = lista<{ mes: string; valor: number }>('por_mes')
  const distribuido = corretores.reduce((s, c) => s + Number(c.valor), 0)
  return (
    <div className="space-y-4">
      <section
        aria-label="Resumo das comissões"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <CartaoIndicador
          destaque
          rotulo={`Recebido ${periodo}`}
          valor={<ValorReais valor={n('recebido')} />}
          detalhe="Parte da corretora"
        />
        <CartaoIndicador
          rotulo="Distribuído aos corretores"
          valor={<ValorReais valor={distribuido} />}
          detalhe={`${corretores.length} corretor(es)`}
        />
        <CartaoIndicador
          rotulo="Parte do parceiro (Uniforte)"
          valor={<ValorReais valor={n('parceiro')} />}
          detalhe="Sobre as comissões recebidas"
        />
        <CartaoIndicador
          rotulo="Em atraso"
          valor={<ValorReais valor={n('valor_atrasado')} />}
          detalhe={
            n('atrasadas')
              ? `${n('atrasadas')} parte(s) de meses anteriores sem recebimento`
              : 'Nada em atraso'
          }
          href={n('atrasadas') ? '/credito/comissoes?status=abertas' : undefined}
        />
      </section>
      <p className="text-muted-foreground text-sm">
        Previsto {periodo}:{' '}
        <strong className="text-foreground">{formatarMoeda(n('previsto'))}</strong> · já recebido
        desse previsto:{' '}
        <strong className="text-foreground">{formatarMoeda(n('recebido_do_previsto'))}</strong>
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        <Tabela
          titulo="Por corretor"
          vazio="Nenhuma comissão recebida no período."
          linhas={corretores.map((c) => ({
            rotulo: c.corretor,
            valor: Number(c.valor),
            detalhe: `${c.comissoes} parcela(s)`,
          }))}
        />
        <Tabela
          titulo="Por instituição"
          vazio="Nenhuma comissão recebida no período."
          linhas={instituicoes.map((i) => ({ rotulo: i.instituicao, valor: Number(i.valor) }))}
        />
        <Tabela
          titulo="Por mês do recebimento"
          vazio="Nenhuma comissão recebida no período."
          linhas={meses.map((m) => ({ rotulo: rotuloMes(m.mes), valor: Number(m.valor) }))}
        />
      </div>
    </div>
  )
}
