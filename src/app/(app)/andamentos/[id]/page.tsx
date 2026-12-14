import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { Badge } from '@/components/ui/badge'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { LinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import {
  AnotarAndamento,
  ExcluirAndamento,
  ExcluirMovimento,
  SituacaoAndamento,
} from '@/features/andamentos/componentes/acoes-andamento'
import {
  autorDoMovimento,
  ROTULO_TIPO,
  tomDoMovimento,
  type TipoAndamento,
} from '@/features/andamentos/tipos'
import { contextoClientes } from '@/features/clientes/dados'
import { formatarDataHora } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Em andamento' }

type Params = Promise<{ id: string }>

async function Conteudo({ params }: { params: Params }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase } = await contextoClientes()
  const [{ data: caso }, { data: movimentos }, { data: perfis }] = await Promise.all([
    supabase
      .from('andamentos')
      .select(
        'id, tipo, titulo, situacao, origem, referencia, cliente_id, apolice_id, sinistro_id, renovacao_id, criado_em, encerrado_em, clientes(nome), apolices(numero_apolice, ramos(nome), seguradoras(nome)), sinistros(numero_sinistro)',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('andamento_movimentos')
      .select('id, quando, tipo, pessoa, usuario_id, resumo, trecho')
      .eq('andamento_id', id)
      .order('quando', { ascending: false })
      .order('criado_em', { ascending: false }),
    supabase.from('perfis').select('id, nome'),
  ])
  if (!caso) notFound()
  const nomes = Object.fromEntries((perfis ?? []).map((p) => [p.id, p.nome]))
  const ap = caso.apolices as unknown as {
    numero_apolice: string | null
    ramos: { nome: string } | null
    seguradoras: { nome: string } | null
  } | null
  const cliente = caso.clientes as unknown as { nome: string } | null
  const sinistro = caso.sinistros as unknown as { numero_sinistro: string | null } | null

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo={caso.titulo}
        descricao={`${ROTULO_TIPO[caso.tipo as TipoAndamento]} · aberto em ${formatarDataHora(caso.criado_em)}${caso.origem === 'email' ? ' pelos e-mails' : ''}`}
        voltarPara={`/andamentos?aba=${caso.tipo}`}
        acoes={
          <div className="flex flex-wrap gap-2">
            <SituacaoAndamento id={caso.id} situacao={caso.situacao} />
            <ExcluirAndamento id={caso.id} voltarPara={`/andamentos?aba=${caso.tipo}`} />
          </div>
        }
      />

      <section
        aria-label="Vínculos"
        className="rounded-cartao border-border bg-card grid gap-3 border p-4 text-sm sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <p className="text-muted-foreground text-xs">Situação</p>
          {caso.situacao === 'aberto' ? (
            <Badge tom="atencao">Em andamento</Badge>
          ) : (
            <Badge tom="ok">
              Encerrado{caso.encerrado_em ? ` em ${formatarDataHora(caso.encerrado_em)}` : ''}
            </Badge>
          )}
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Cliente</p>
          {caso.cliente_id && cliente ? (
            <Link href={`/clientes/${caso.cliente_id}`} className="font-medium hover:underline">
              {cliente.nome}
            </Link>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Apólice</p>
          {caso.apolice_id && ap ? (
            <Link href={`/apolices/${caso.apolice_id}`} className="font-medium hover:underline">
              {[ap.ramos?.nome, ap.numero_apolice].filter(Boolean).join(' · ')}
            </Link>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
          {ap?.seguradoras?.nome && (
            <p className="text-muted-foreground text-xs">{ap.seguradoras.nome}</p>
          )}
        </div>
        <div>
          <p className="text-muted-foreground text-xs">
            {caso.sinistro_id ? 'Sinistro' : caso.renovacao_id ? 'Renovação' : 'Referência'}
          </p>
          {caso.sinistro_id ? (
            <Link href={`/sinistros/${caso.sinistro_id}`} className="font-medium hover:underline">
              {sinistro?.numero_sinistro ?? 'Abrir sinistro'}
            </Link>
          ) : caso.renovacao_id ? (
            <Link href={`/renovacoes/${caso.renovacao_id}`} className="font-medium hover:underline">
              Abrir renovação
            </Link>
          ) : (
            <span className="text-muted-foreground">{caso.referencia ?? '—'}</span>
          )}
        </div>
      </section>

      <section aria-labelledby="historico" className="space-y-4">
        <h2 id="historico" className="text-estrutura font-semibold">
          Histórico
        </h2>
        {caso.situacao === 'aberto' && <AnotarAndamento id={caso.id} />}
        <LinhaDoTempo
          eventos={(movimentos ?? []).map((m) => ({
            id: m.id,
            quando: m.quando,
            titulo: m.resumo,
            descricao: m.trecho || undefined,
            autor: autorDoMovimento(m, nomes),
            tom: tomDoMovimento(m.tipo),
            acao: <ExcluirMovimento id={m.id} casoId={caso.id} />,
          }))}
        />
        <p className="text-muted-foreground text-xs">
          Dos e-mails ficam o assunto, a data, quem enviou ou recebeu e um trecho curto do que foi
          tratado (sem a conversa citada e sem assinatura).
        </p>
      </section>
    </div>
  )
}

export default function PaginaAndamento({ params }: { params: Params }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo params={params} />
    </Suspense>
  )
}
