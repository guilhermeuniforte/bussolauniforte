import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { ExternalLink, Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista, EstadoVazio } from '@/components/padroes/estados'
import { LinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import {
  AnotarAndamento,
  ExcluirAndamento,
  ExcluirMovimento,
  NovoAndamento,
  SituacaoAndamento,
  VincularAndamento,
} from '@/features/andamentos/componentes/acoes-andamento'
import {
  ABAS_ANDAMENTO,
  autorDoMovimento,
  haQuanto,
  lerAbaAndamento,
  lerSituacaoAndamento,
  ROTULO_ABA,
  solicitanteDoCaso,
  statusDoCaso,
  tituloBloco,
  tomDoMovimento,
  type TipoAndamento,
} from '@/features/andamentos/tipos'
import { TabelaCasos, type LinhaCaso } from '@/features/andamentos/componentes/tabela-casos'
import { contextoClientes } from '@/features/clientes/dados'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Em andamento' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const aba = lerAbaAndamento(texto(p.aba))
  const situacao = lerSituacaoAndamento(texto(p.situacao))
  const { supabase } = await contextoClientes()
  const [{ data: lista }, { data: contagem }] = await Promise.all([
    supabase.rpc('andamentos_listar', {
      p_tipo: aba === 'a_vincular' ? null : aba,
      p_situacao: situacao,
    }),
    supabase.rpc('contar_andamentos'),
  ])
  const conta = (contagem ?? {}) as Record<string, number>
  const casos = (lista ?? []).filter((c) => (aba === 'a_vincular' ? !c.cliente_id : true))
  // Histórico de todos os casos da aba de uma vez (cada bloco mostra o seu).
  const ids = casos.map((c) => c.id)
  const [{ data: movs }, { data: perfis }] = await Promise.all([
    ids.length
      ? supabase
          .from('andamento_movimentos')
          .select('id, andamento_id, quando, tipo, pessoa, usuario_id, resumo')
          .in('andamento_id', ids)
          .order('quando', { ascending: false })
          .order('criado_em', { ascending: false })
          .limit(3000)
      : Promise.resolve({ data: [] as never[] }),
    supabase.from('perfis').select('id, nome'),
  ])
  const nomes = Object.fromEntries((perfis ?? []).map((p) => [p.id, p.nome]))
  const historico = new Map<string, NonNullable<typeof movs>>()
  for (const m of movs ?? [])
    historico.set(m.andamento_id, [...(historico.get(m.andamento_id) ?? []), m])
  const link = (a: string, s = situacao) =>
    `/andamentos?aba=${a}${s === 'encerrado' ? '&situacao=encerrado' : ''}`

  const contaTipo = (t: TipoAndamento) => conta[t] ?? 0
  const linhas: LinhaCaso[] = []
  const janelas: Record<string, React.ReactNode> = {}
  for (const c of casos) {
    const cab = tituloBloco(c)
    const movsCaso = historico.get(c.id) ?? []
    // Descrição: tipo + ramo/número (ou nº do sinistro) e o assunto, quando acrescenta algo.
    const descricao = cab.titulo.includes(c.titulo) ? cab.titulo : `${cab.titulo} — ${c.titulo}`
    linhas.push({
      id: c.id,
      cliente: cab.cliente,
      semCliente: !c.cliente_id,
      descricao,
      detalhe: c.ultimo_resumo,
      solicitante: solicitanteDoCaso(movsCaso, nomes),
      quando: haQuanto(c.ultimo_movimento_em),
      status: statusDoCaso(c.situacao, movsCaso[0]?.tipo),
      busca: [cab.cliente, cab.titulo, c.titulo, c.numero_apolice, c.numero_sinistro]
        .filter(Boolean)
        .join(' '),
    })
    const eventos = movsCaso.map((m) => ({
      id: m.id,
      quando: m.quando,
      titulo: m.resumo,
      autor: autorDoMovimento(m, nomes),
      tom: tomDoMovimento(m.tipo),
      acao: <ExcluirMovimento id={m.id} casoId={c.id} />,
    }))
    janelas[c.id] = (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {!c.cliente_id && <VincularAndamento id={c.id} />}
          <SituacaoAndamento id={c.id} situacao={c.situacao} />
          <ExcluirAndamento id={c.id} />
          <Button asChild variant="fantasma" size="sm">
            <Link href={`/andamentos/${c.id}`}>
              <ExternalLink aria-hidden /> Abrir ficha
            </Link>
          </Button>
          {c.cliente_id && (
            <Button asChild variant="fantasma" size="sm">
              <Link href={`/clientes/${c.cliente_id}`}>Cliente</Link>
            </Button>
          )}
          {c.apolice_id && (
            <Button asChild variant="fantasma" size="sm">
              <Link href={`/apolices/${c.apolice_id}`}>Apólice</Link>
            </Button>
          )}
          {c.sinistro_id && (
            <Button asChild variant="fantasma" size="sm">
              <Link href={`/sinistros/${c.sinistro_id}`}>Sinistro</Link>
            </Button>
          )}
        </div>
        {c.situacao === 'aberto' && <AnotarAndamento id={c.id} />}
        <h3 className="text-sm font-semibold">Histórico ({c.movimentos})</h3>
        {eventos.length ? (
          <LinhaDoTempo eventos={eventos} />
        ) : (
          <p className="text-muted-foreground text-sm">Sem movimentos ainda.</p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section
        aria-label="Casos abertos por tipo"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {(['cotacao', 'endosso', 'renovacao', 'sinistro'] as const).map((t) => (
          <Link
            key={t}
            href={link(t, 'aberto')}
            className={cn(
              'rounded-cartao border-border bg-card hover:bg-muted block border p-4 transition-colors',
              aba === t && 'ring-azul-violeta ring-2',
            )}
          >
            <span className="text-muted-foreground block text-sm">{ROTULO_ABA[t]}</span>
            <span className="text-estrutura block text-3xl font-semibold tabular-nums">
              {contaTipo(t)}
            </span>
          </Link>
        ))}
      </section>

      <nav aria-label="Tipo" className="flex flex-wrap items-center gap-2">
        {ABAS_ANDAMENTO.map((a) => (
          <Button
            key={a}
            asChild
            size="sm"
            variant={a === aba ? 'default' : 'contorno'}
            className={cn(a === 'a_vincular' && !conta.a_vincular && a !== aba && 'opacity-70')}
          >
            <Link href={link(a)} aria-current={a === aba ? 'page' : undefined}>
              {ROTULO_ABA[a]}
              <span className="tabular-nums opacity-80">({conta[a] ?? 0})</span>
            </Link>
          </Button>
        ))}
        <div className="ml-auto flex gap-1 text-sm">
          <Link
            href={link(aba, 'aberto')}
            className={cn(
              'rounded-full px-3 py-1',
              situacao === 'aberto' && 'bg-muted font-medium',
            )}
          >
            Abertos
          </Link>
          <Link
            href={link(aba, 'encerrado')}
            className={cn(
              'rounded-full px-3 py-1',
              situacao === 'encerrado' && 'bg-muted font-medium',
            )}
          >
            Encerrados
          </Link>
        </div>
      </nav>

      {aba === 'a_vincular' && (
        <p className="text-muted-foreground text-sm">
          E-mails em que não achei a apólice, o sinistro ou o cliente. Abra o caso e use
          &quot;Vincular&quot;.
        </p>
      )}

      {casos.length === 0 ? (
        <EstadoVazio
          icone={Inbox}
          titulo={situacao === 'aberto' ? 'Nada em andamento aqui' : 'Nenhum caso encerrado'}
          descricao="Os casos aparecem sozinhos com os e-mails recebidos e enviados pela equipe, ou pelo botão Novo andamento."
        />
      ) : (
        <TabelaCasos linhas={linhas} janelas={janelas} />
      )}
    </div>
  )
}

export default function PaginaAndamentos({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Em andamento"
        descricao="Endossos, renovações, cotações e sinistros com o histórico do que foi feito, quando e por quem. Preenchido sozinho pelos e-mails recebidos e enviados."
        acoes={<NovoAndamento />}
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
