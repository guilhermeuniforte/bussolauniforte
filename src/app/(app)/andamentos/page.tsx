import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Inbox, Mail, PenLine } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista, EstadoVazio } from '@/components/padroes/estados'
import { NovoAndamento } from '@/features/andamentos/componentes/acoes-andamento'
import {
  ABAS_ANDAMENTO,
  haQuanto,
  lerAbaAndamento,
  lerSituacaoAndamento,
  ROTULO_ABA,
  ROTULO_TIPO,
  type TipoAndamento,
} from '@/features/andamentos/tipos'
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
  const link = (a: string, s = situacao) =>
    `/andamentos?aba=${a}${s === 'encerrado' ? '&situacao=encerrado' : ''}`

  return (
    <div className="space-y-5">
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
        <ul className="divide-border rounded-cartao border-border bg-card divide-y border">
          {casos.map((c) => (
            <li key={c.id} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {aba === 'a_vincular' && (
                    <Badge tom="neutro">{ROTULO_TIPO[c.tipo as TipoAndamento]}</Badge>
                  )}
                  <Link href={`/andamentos/${c.id}`} className="font-medium hover:underline">
                    {c.titulo}
                  </Link>
                </div>
                <p className="text-muted-foreground text-sm">
                  {c.cliente_nome ?? (
                    <span className="text-status-atencao">Sem cliente vinculado</span>
                  )}
                  {c.ramo ? ` · ${c.ramo}` : ''}
                  {c.numero_apolice ? ` ${c.numero_apolice}` : ''}
                  {c.numero_sinistro ? ` · sinistro ${c.numero_sinistro}` : ''}
                </p>
                {c.ultimo_resumo && (
                  <p className="text-muted-foreground flex items-center gap-1 truncate text-xs">
                    {c.origem === 'email' ? (
                      <Mail aria-hidden className="size-3 shrink-0" />
                    ) : (
                      <PenLine aria-hidden className="size-3 shrink-0" />
                    )}
                    {c.ultimo_resumo}
                    {c.ultima_pessoa ? ` · ${c.ultima_pessoa}` : ''}
                  </p>
                )}
              </div>
              <div className="text-muted-foreground text-right text-xs">
                <p>{haQuanto(c.ultimo_movimento_em)}</p>
                <p>{c.movimentos} movimento(s)</p>
              </div>
            </li>
          ))}
        </ul>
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
