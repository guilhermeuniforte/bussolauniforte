import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { Marca } from '@/components/marca'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { FORMAS_PAGAMENTO } from '@/features/apolices/esquemas'
import { hojeSP, listarCotacoes } from '@/features/comercial/dados'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { BotaoImprimir } from './botao-imprimir'

export const metadata: Metadata = { title: 'Comparativo de cotações' }

type Params = Promise<Record<string, string | string[] | undefined>>
const uuid = (v: unknown) => (typeof v === 'string' && z.uuid().safeParse(v).success ? v : null)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const oportunidade = uuid(p.oportunidade)
  const renovacao = uuid(p.renovacao)
  if (!oportunidade === !renovacao) notFound()
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()

  let cliente = ''
  let ramo = ''
  if (oportunidade) {
    const { data } = await supabase
      .from('oportunidades')
      .select('clientes(nome), ramos(nome)')
      .eq('id', oportunidade)
      .maybeSingle()
    if (!data) notFound()
    cliente = data.clientes?.nome ?? ''
    ramo = data.ramos?.nome ?? ''
  } else {
    const { data } = await supabase
      .from('renovacoes')
      .select('apolices!renovacoes_apolice_id_fkey(clientes(nome), ramos(nome))')
      .eq('id', renovacao!)
      .maybeSingle()
    if (!data) notFound()
    cliente = data.apolices?.clientes?.nome ?? ''
    ramo = data.apolices?.ramos?.nome ?? ''
  }

  const cotacoes = (
    await listarCotacoes(supabase, oportunidade ? { oportunidade } : { renovacao: renovacao! })
  ).filter((c) => (c.status === 'recebida' || c.status === 'escolhida') && c.premio_total)
  const linhas: { rotulo: string; valor: (c: (typeof cotacoes)[number]) => React.ReactNode }[] = [
    {
      rotulo: 'Prêmio total',
      valor: (c) => <strong className="text-base">{formatarMoeda(c.premio_total!)}</strong>,
    },
    {
      rotulo: 'Prêmio líquido',
      valor: (c) => (c.premio_liquido !== null ? formatarMoeda(c.premio_liquido) : '—'),
    },
    {
      rotulo: 'Pagamento',
      valor: (c) =>
        [
          c.forma_pagamento
            ? FORMAS_PAGAMENTO[c.forma_pagamento as keyof typeof FORMAS_PAGAMENTO]
            : null,
          c.qtd_parcelas
            ? `${c.qtd_parcelas}x de ${formatarMoeda(Math.round((c.premio_total! / c.qtd_parcelas) * 100) / 100)}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ') || '—',
    },
    { rotulo: 'Franquia', valor: (c) => c.franquia ?? '—' },
    {
      rotulo: 'Coberturas',
      valor: (c) => <span className="whitespace-pre-line">{c.coberturas ?? '—'}</span>,
    },
    { rotulo: 'Validade da proposta', valor: (c) => (c.validade ? formatarData(c.validade) : '—') },
  ]

  return (
    <article className="mx-auto max-w-5xl space-y-6 bg-white p-6 text-neutral-900 print:max-w-none print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
        <div className="space-y-2">
          <Marca tamanho={36} />
          <h1 className="text-2xl font-semibold">Comparativo de cotações</h1>
          <p className="text-sm text-neutral-600">
            {cliente}
            {ramo ? ` · ${ramo}` : ''} · {formatarData(hojeSP())}
          </p>
        </div>
        <BotaoImprimir />
      </header>
      {cotacoes.length === 0 ? (
        <p className="text-sm text-neutral-600">
          Nenhuma cotação recebida com valor para comparar.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="w-40 border-b border-neutral-200 p-3 text-left font-medium text-neutral-500"
                >
                  <span className="sr-only">Item</span>
                </th>
                {cotacoes.map((c) => (
                  <th
                    key={c.id}
                    scope="col"
                    className="border-b border-neutral-200 p-3 text-left align-bottom"
                  >
                    {c.status === 'escolhida' && (
                      <span className="mb-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        Recomendada
                      </span>
                    )}
                    <span className="block font-semibold">{c.seguradoras?.nome}</span>
                    {c.produtos?.nome && (
                      <span className="block text-xs font-normal text-neutral-500">
                        {c.produtos.nome}
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.rotulo} className="align-top">
                  <th
                    scope="row"
                    className="border-b border-neutral-100 p-3 text-left font-medium text-neutral-500"
                  >
                    {l.rotulo}
                  </th>
                  {cotacoes.map((c) => (
                    <td
                      key={c.id}
                      className={`border-b border-neutral-100 p-3 ${c.status === 'escolhida' ? 'bg-emerald-50/60' : ''}`}
                    >
                      {l.valor(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <footer className="border-t border-neutral-200 pt-4 text-xs text-neutral-500">
        Valores informados pelas seguradoras e sujeitos à aceitação do risco. Corretor:{' '}
        {perfil.nome} · Uniforte Seguros.
      </footer>
    </article>
  )
}

export default function PaginaComparativo({ searchParams }: { searchParams: Params }) {
  return (
    <main className="min-h-dvh bg-white print:bg-white">
      <Suspense fallback={<p className="p-6 text-sm">Carregando…</p>}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
