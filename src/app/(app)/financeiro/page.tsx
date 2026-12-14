import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { BotaoRotinaFinanceiro } from '@/features/financeiro/componentes/botoes-admin'
import { FiltrosFinanceiro } from '@/features/financeiro/componentes/filtros-financeiro'
import { TabelaParcelas } from '@/features/financeiro/componentes/tabela-parcelas'
import { mesDoFiltro, type Params } from '@/features/financeiro/dados'
import { mesParaData, nomeMes } from '@/features/renovacoes/esquemas'

export const metadata: Metadata = { title: 'Financeiro' }

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const mes = mesDoFiltro(p.mes) ?? ''
  const { supabase, ehAdmin } = await contextoClientes()
  const [{ data: ind }, { data: atrasadas }] = await Promise.all([
    supabase.rpc('indicadores_financeiro', { p_mes: mesParaData(mes)! }),
    supabase.rpc('buscar_parcelas', { p_status: 'atrasada', p_limite: 100 }),
  ])
  const i = ind ?? {
    parcelas_atrasadas: 0,
    valor_atrasado: 0,
    parcelas_mes: 0,
    valor_parcelas_mes: 0,
    comissao_prevista: 0,
    comissao_a_receber: 0,
    comissao_recebida: 0,
    divergentes: 0,
    linhas_pendentes: 0,
    atrasadas_anteriores: 0,
  }
  const nome = nomeMes(mes).split(' de ')[0].toLowerCase()
  return (
    <div className="space-y-6">
      <FiltrosFinanceiro mes={mes} />
      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoIndicador
          destaque
          rotulo={`Comissão a receber em ${nome}`}
          valor={<ValorReais valor={Number(i.comissao_a_receber)} />}
          detalhe={`Prevista no mês: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(i.comissao_prevista))}`}
          href={`/financeiro/comissoes?mes=${mes}&status=prevista`}
        />
        <CartaoIndicador
          rotulo={`Comissão recebida em ${nome}`}
          valor={<ValorReais valor={Number(i.comissao_recebida)} />}
          detalhe={
            i.atrasadas_anteriores
              ? `${i.atrasadas_anteriores} comissão(ões) de meses anteriores ainda sem recebimento`
              : 'Nada pendente de meses anteriores'
          }
          href={`/financeiro/comissoes?mes=${mes}&status=recebida`}
        />
        <CartaoIndicador
          rotulo="Parcelas em atraso (clientes)"
          valor={<ValorReais valor={Number(i.valor_atrasado)} />}
          detalhe={`${i.parcelas_atrasadas} parcela(s) · ${i.parcelas_mes} vencendo em ${nome}${i.parcelas_sem_informacao ? ` · ${i.parcelas_sem_informacao} sem informação` : ''}`}
          href="/financeiro/inadimplentes"
        />
        <CartaoIndicador
          rotulo="Diferenças para revisar"
          valor={Number(i.divergentes) + Number(i.linhas_pendentes)}
          detalhe={`${i.divergentes} comissão(ões) com diferença · ${i.linhas_pendentes} linha(s) de extrato sem par`}
          href="/financeiro/conferencia"
        />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Parcelas em atraso</h2>
        <p className="text-muted-foreground text-sm">
          Atraso pode suspender a cobertura: avise o cliente. Os corretores da apólice recebem o
          aviso no sino e no celular.
        </p>
        <TabelaParcelas linhas={atrasadas ?? []} nomeArquivo="parcelas-em-atraso" porPagina={10} />
      </section>
      {ehAdmin && (
        <div className="flex justify-end">
          <BotaoRotinaFinanceiro />
        </div>
      )}
    </div>
  )
}

export default function PaginaFinanceiro({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  )
}
