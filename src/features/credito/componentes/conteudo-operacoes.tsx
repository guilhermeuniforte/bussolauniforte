import Link from 'next/link'
import { Alert } from '@/components/ui/alert'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { contextoClientes } from '@/features/clientes/dados'
import { ListaOperacoes } from '@/features/credito/componentes/lista-operacoes'
import { buscarOperacoes } from '@/features/credito/dados'
import { hojeSP } from '@/features/comercial/periodo'
import { cn } from '@/lib/utils'

export type Params = Promise<Record<string, string | string[] | undefined>>
const SITUACOES = [
  { valor: 'abertas', rotulo: 'Em andamento' },
  { valor: 'concluidas', rotulo: 'Concluídas' },
  { valor: 'todas', rotulo: 'Todas' },
] as const

// Consórcio: a cota contratada é o normal (fica meses ou anos ativa), então a aba abre nas ativas.
const SITUACOES_CONSORCIO = [
  { valor: 'ativas', rotulo: 'Ativas', etapas: ['contratada', 'contemplada', 'liberada'] },
  {
    valor: 'abertas',
    rotulo: 'Em negociação',
    etapas: ['simulacao', 'documentacao', 'em_analise', 'aprovada'],
  },
  { valor: 'encerradas', rotulo: 'Encerradas', etapas: ['recusada', 'cancelada'] },
  { valor: 'todas', rotulo: 'Todas', etapas: null },
] as const

/** Lista de operações (Módulo 9). `consorcio`: só consórcios (aba própria, 15/12/2026). */
export async function ConteudoOperacoes({
  searchParams,
  consorcio = false,
}: {
  searchParams: Params
  consorcio?: boolean
}) {
  const base = consorcio ? '/credito/consorcios/cotas' : '/credito'
  const p = await searchParams
  const opcoes: readonly { valor: string; rotulo: string }[] = consorcio
    ? SITUACOES_CONSORCIO
    : SITUACOES
  const padrao = consorcio ? 'ativas' : 'abertas'
  const situacao = opcoes.find((s) => s.valor === p.situacao)?.valor ?? padrao
  const etapasConsorcio = SITUACOES_CONSORCIO.find((s) => s.valor === situacao)?.etapas ?? null
  const { supabase } = await contextoClientes()
  const mes = `${hojeSP().slice(0, 7)}-01`
  const [linhas, ind, produtos] = await Promise.all([
    buscarOperacoes(supabase, {
      etapa: consorcio || situacao === 'todas' ? null : situacao,
      modalidade: consorcio ? 'consorcio' : null,
    }),
    supabase.rpc('indicadores_credito', { p_mes: mes }),
    supabase.from('produtos_financeiros').select('id', { count: 'exact', head: true }),
  ])
  const d = consorcio ? null : ind.data
  // Operações: crédito e financiamentos; os consórcios têm a aba deles.
  const lista = consorcio
    ? linhas.filter(
        (o) => !etapasConsorcio || (etapasConsorcio as readonly string[]).includes(o.etapa),
      )
    : linhas.filter((o) => o.modalidade !== 'consorcio')
  return (
    <div className="space-y-6">
      {!produtos.count && (
        <Alert tom="info">
          Comece cadastrando as instituições e os produtos (com a regra de comissão) em{' '}
          <Link href="/cadastros/instituicoes-produtos" className="font-medium underline">
            Instituições e produtos
          </Link>
          .
        </Alert>
      )}
      {d && (
        <section
          aria-label="Indicadores do mês"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <CartaoIndicador
            destaque
            rotulo="Em andamento"
            valor={d.em_andamento}
            detalhe={<ValorReais valor={Number(d.valor_andamento)} />}
          />
          <CartaoIndicador
            rotulo="Fechadas no mês"
            valor={d.fechadas_mes}
            detalhe={`Volume ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(d.volume_mes))}`}
          />
          <CartaoIndicador
            rotulo="Comissão prevista no mês"
            valor={<ValorReais valor={Number(d.comissao_prevista)} />}
            detalhe="Parte da corretora"
          />
          <CartaoIndicador
            rotulo="Comissão recebida no mês"
            valor={<ValorReais valor={Number(d.comissao_recebida)} />}
            detalhe={
              d.comissao_atrasada
                ? `${d.comissao_atrasada} parte(s) de meses anteriores em aberto`
                : 'Nada em atraso'
            }
            href={d.comissao_atrasada ? '/credito/comissoes?status=abertas' : undefined}
          />
        </section>
      )}
      <nav aria-label="Situação" className="flex flex-wrap gap-2">
        {opcoes.map((s) => (
          <Link
            key={s.valor}
            href={s.valor === padrao ? base : `${base}?situacao=${s.valor}`}
            aria-current={situacao === s.valor ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full border px-4 text-sm',
              situacao === s.valor
                ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {s.rotulo}
          </Link>
        ))}
      </nav>
      <ListaOperacoes linhas={lista} />
    </div>
  )
}
