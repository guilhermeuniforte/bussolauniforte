import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { ListaOperacoes } from '@/features/credito/componentes/lista-operacoes'
import { NavegacaoCredito } from '@/features/credito/componentes/navegacao-credito'
import { buscarOperacoes } from '@/features/credito/dados'
import { hojeSP } from '@/features/comercial/periodo'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Crédito e consórcio' }

type Params = Promise<Record<string, string | string[] | undefined>>
const SITUACOES = [
  { valor: 'abertas', rotulo: 'Em andamento' },
  { valor: 'concluidas', rotulo: 'Concluídas' },
  { valor: 'todas', rotulo: 'Todas' },
] as const

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const situacao = SITUACOES.find((s) => s.valor === p.situacao)?.valor ?? 'abertas'
  const { supabase } = await contextoClientes()
  const mes = `${hojeSP().slice(0, 7)}-01`
  const [linhas, ind, produtos] = await Promise.all([
    buscarOperacoes(supabase, { etapa: situacao === 'todas' ? null : situacao }),
    supabase.rpc('indicadores_credito', { p_mes: mes }),
    supabase.from('produtos_financeiros').select('id', { count: 'exact', head: true }),
  ])
  const d = ind.data
  return (
    <div className="space-y-6">
      {!produtos.count && (
        <Alert tom="info">
          Comece cadastrando as instituições e os produtos (com a regra de comissão) em{' '}
          <Link href="/credito/cadastros" className="font-medium underline">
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
        {SITUACOES.map((s) => (
          <Link
            key={s.valor}
            href={s.valor === 'abertas' ? '/credito' : `/credito?situacao=${s.valor}`}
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
      <ListaOperacoes linhas={linhas} />
    </div>
  )
}

export default function PaginaCredito({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Crédito e consórcio"
        descricao="Consórcios, crédito com garantia de imóvel ou veículo e financiamentos."
        acoes={
          <Button asChild>
            <Link href="/credito/nova">
              <Plus aria-hidden /> Nova operação
            </Link>
          </Button>
        }
      />
      <NavegacaoCredito />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
