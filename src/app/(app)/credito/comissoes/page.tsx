import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { AnaliseComissoesConsorcio } from '@/features/credito/componentes/analise-comissoes'
import { NavegacaoCredito } from '@/features/credito/componentes/navegacao-credito'
import { TabelaComissoesCredito } from '@/features/credito/componentes/tabela-comissoes-credito'
import { buscarComissoesCredito } from '@/features/credito/dados'
import { STATUS_COMISSAO_CREDITO } from '@/features/credito/esquemas'
import { FiltrosFinanceiro } from '@/features/financeiro/componentes/filtros-financeiro'
import { mesDoFiltro, texto, type Params } from '@/features/financeiro/dados'
import { mesParaData } from '@/features/renovacoes/esquemas'
import { formatarMoeda } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Comissões · Consórcios' }

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const status = ['abertas', ...Object.keys(STATUS_COMISSAO_CREDITO)].includes(
    texto(p.status) ?? '',
  )
    ? texto(p.status)!
    : null
  // Com "abertas" e sem mês escolhido, mostra todos os meses (o que ainda não foi recebido).
  const mes = status === 'abertas' && !texto(p.mes) ? null : mesDoFiltro(p.mes, true)
  const { supabase } = await contextoClientes()
  const de = mes ? mesParaData(mes)! : '2000-01-01'
  const ate = mes ? mesParaData(mes)! : '2100-12-01'
  const [linhas, { data: analise }] = await Promise.all([
    buscarComissoesCredito(supabase, { mes: mes ? mesParaData(mes) : null, status }),
    supabase.rpc('comissoes_consorcio_analise', { p_de: de, p_ate: ate }),
  ])
  const ativas = linhas.filter((c) => c.status !== 'cancelada')
  const esperado = ativas.reduce((s, c) => s + c.valor_corretora, 0)
  const recebido = ativas.reduce((s, c) => s + (c.valor_recebido ?? 0), 0)
  return (
    <div className="space-y-4">
      <FiltrosFinanceiro
        mes={mes}
        permitirTodos
        filtros={[
          {
            chave: 'status',
            rotulo: 'Situação',
            opcoes: [
              { valor: 'abertas', rotulo: 'Ainda não recebidas' },
              ...Object.entries(STATUS_COMISSAO_CREDITO).map(([valor, rotulo]) => ({
                valor,
                rotulo,
              })),
            ],
          },
        ]}
      />
      <AnaliseComissoesConsorcio
        analise={(analise ?? {}) as Record<string, unknown>}
        periodo={mes ? 'no mês' : 'em todo o período'}
      />
      <h2 className="pt-2 font-semibold">Parcelas de comissão</h2>
      <p className="text-muted-foreground text-sm">
        Esperado para a corretora:{' '}
        <strong className="text-foreground">{formatarMoeda(esperado)}</strong> · recebido{' '}
        <strong className="text-foreground">{formatarMoeda(recebido)}</strong>
      </p>
      <TabelaComissoesCredito linhas={linhas} />
    </div>
  )
}

export default function PaginaComissoesCredito({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Consórcios"
        descricao="Comissões recebidas dos consórcios e como foram distribuídas entre os corretores. Também aparecem no extrato de cada corretor."
      />
      <NavegacaoCredito />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
