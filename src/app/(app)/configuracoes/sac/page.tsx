import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import { FavoritoSac } from '@/features/sac/componentes/favorito-sac'
import { ReceptorDadosSac } from '@/features/sac/componentes/receptor-dados-sac'
import { listarProdutores, periodoProximaAtualizacao, ultimasExecucoes } from '@/features/sac/dados'
import { formatarData, formatarDataHora } from '@/lib/formatadores'
import { hojeSP } from '@/lib/periodo'

export const metadata: Metadata = { title: 'SAC (SacWeb)' }

type Params = Promise<Record<string, string | string[] | undefined>>
type Sinc = {
  apolices_novas?: number
  apolices_atualizadas?: number
  clientes_novos?: number
  endossos?: number
  cancelamentos?: number
  sem_seguradora?: string[]
  sem_ramo?: string[]
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase } = await contextoClientes()
  const [produtores, padrao, execucoes] = await Promise.all([
    listarProdutores(supabase),
    periodoProximaAtualizacao(supabase, hojeSP()),
    ultimasExecucoes(supabase),
  ])
  // Período escolhido à mão (ex.: refazer um mês): ?inicio=aaaa-mm-dd&fim=aaaa-mm-dd
  const data = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
  const inicio = data(p.inicio)
  const fim = data(p.fim)
  const periodo =
    inicio && fim && inicio <= fim && inicio >= '2020-01-01'
      ? { inicio, fim: fim > padrao.fim ? padrao.fim : fim, completa: false }
      : padrao
  const pendentes = (
    execucoes.find((e) => e.situacao === 'concluida')?.resumo as { sincronizacao?: Sinc } | null
  )?.sincronizacao
  return (
    <div className="space-y-8">
      {p.receber ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Recebendo do SacWeb</h2>
          <ReceptorDadosSac produtores={produtores} periodo={periodo} />
        </section>
      ) : (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Como atualizar</h2>
          <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-sm">
            <li>
              Arraste o botão abaixo para a barra de favoritos do Chrome (só na primeira vez).
            </li>
            <li>Entre no SacWeb com seu usuário.</li>
            <li>
              Com o SacWeb aberto, clique no favorito <b>Atualizar do SAC</b>. A Bússola abre numa
              aba ao lado e recebe{' '}
              {periodo.completa
                ? 'tudo desde 01/01/2025 (primeira carga, demora)'
                : 'os últimos 45 dias'}
              .
            </li>
            <li>Deixe as duas abas abertas até aparecer &quot;Concluído&quot;.</li>
          </ol>
          <FavoritoSac />
        </section>
      )}

      {pendentes &&
        ((pendentes.sem_seguradora?.length ?? 0) > 0 || (pendentes.sem_ramo?.length ?? 0) > 0) && (
          <section className="space-y-2 rounded-lg border p-4 text-sm">
            <h2 className="font-semibold">Apólices do SAC que não entraram</h2>
            {(pendentes.sem_seguradora?.length ?? 0) > 0 && (
              <p>
                Seguradora sem correspondente na Bússola: {pendentes.sem_seguradora?.join(', ')}.
                Cadastre em Cadastros → Seguradoras.
              </p>
            )}
            {(pendentes.sem_ramo?.length ?? 0) > 0 && (
              <p>Produto sem ramo correspondente: {pendentes.sem_ramo?.join(', ')}.</p>
            )}
          </section>
        )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Últimas atualizações</h2>
        {execucoes.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhuma atualização ainda.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Quando</th>
                  <th className="p-2">Quem</th>
                  <th className="p-2">Período</th>
                  <th className="p-2">Situação</th>
                  <th className="p-2">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {execucoes.map((e) => {
                  const s = (e.resumo as { sincronizacao?: Sinc } | null)?.sincronizacao
                  return (
                    <tr key={e.id} className="border-t">
                      <td className="p-2 whitespace-nowrap">{formatarDataHora(e.iniciada_em)}</td>
                      <td className="p-2">{(e.perfis as { nome: string } | null)?.nome ?? '—'}</td>
                      <td className="p-2 whitespace-nowrap">
                        {e.periodo_inicio ? formatarData(e.periodo_inicio) : '—'} a{' '}
                        {e.periodo_fim ? formatarData(e.periodo_fim) : '—'}
                      </td>
                      <td className="p-2">
                        {e.situacao === 'concluida'
                          ? 'Concluída'
                          : e.situacao === 'erro'
                            ? 'Com erro'
                            : 'Em andamento'}
                      </td>
                      <td className="text-muted-foreground p-2">
                        {s
                          ? `${s.apolices_novas ?? 0} apólice(s) nova(s), ${s.apolices_atualizadas ?? 0} atualizada(s), ${s.clientes_novos ?? 0} cliente(s) novo(s), ${s.endossos ?? 0} endosso(s), ${s.cancelamentos ?? 0} cancelamento(s)`
                          : (e.erro ?? '')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default function PaginaSac({ searchParams }: { searchParams: Params }) {
  return (
    <div className="max-w-5xl space-y-6">
      <CabecalhoPagina
        titulo="SAC (SacWeb)"
        descricao="Traz do sistema da Uniforte as cotações, propostas, apólices, endossos e comissões do Guilherme, do Marco Túlio e do Francisco."
      />
      <Suspense fallback={<CarregandoLista linhas={3} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
