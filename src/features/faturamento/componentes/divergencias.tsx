'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, ExternalLink, RotateCcw, TrendingDown, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { conferirDivergencia } from '../acoes'
import { resumoDivergencias, textoVariacao, type FaturaDivergente } from '../divergencias'

const mesCurto = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(2, 4)}`

function Historico({ f }: { f: FaturaDivergente }) {
  const h = f.historico ?? []
  const max = Math.max(...h.map((x) => Number(x.valor)), 1)
  return (
    <ul className="flex items-end gap-1.5" aria-label="Valores mês a mês">
      {h.map((x) => {
        const atual = x.competencia === f.competencia
        return (
          <li key={x.competencia} className="flex w-12 flex-col items-center gap-1">
            <span
              className={`block w-6 rounded-t ${atual ? (f.divergencia === 'abaixo' ? 'bg-status-erro' : 'bg-status-atencao') : 'bg-muted-foreground/30'}`}
              style={{ height: `${Math.max(4, (Number(x.valor) / max) * 48)}px` }}
              title={formatarMoeda(Number(x.valor))}
            />
            <span
              className={`text-[10px] tabular-nums ${atual ? 'font-semibold' : 'text-muted-foreground'}`}
            >
              {mesCurto(x.competencia)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function Item({ f }: { f: FaturaDivergente }) {
  const router = useRouter()
  const [ocupado, iniciar] = useTransition()
  const [obs, setObs] = useState(f.observacao ?? '')
  const [abrindo, setAbrindo] = useState(false)
  const rodar = (conferida: boolean) =>
    iniciar(async () => {
      const r = await conferirDivergencia(f.id, conferida, obs)
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(conferida ? 'Marcada como conferida.' : 'Voltou para a lista.')
        setAbrindo(false)
        router.refresh()
      }
    })
  const Icone = f.divergencia === 'abaixo' ? TrendingDown : TrendingUp
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/clientes/${f.cliente_id}`} className="font-medium hover:underline">
            {f.cliente_nome}
          </Link>
          <p className="text-muted-foreground text-xs">
            <Link href={`/apolices/${f.apolice_id}`} className="hover:underline">
              {[f.ramo, f.numero_apolice, f.seguradora].filter(Boolean).join(' · ')}
            </Link>
          </p>
        </div>
        <Badge tom={f.divergencia === 'abaixo' ? 'erro' : 'atencao'}>
          <Icone className="size-3.5" aria-hidden /> {textoVariacao(f)}
        </Badge>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="text-sm">
          <p>
            Fatura de <strong>{mesCurto(f.competencia)}</strong>:{' '}
            <strong className="tabular-nums">{formatarMoeda(Number(f.valor))}</strong>
          </p>
          <p className="text-muted-foreground tabular-nums">
            O normal é {f.referencia !== null ? formatarMoeda(Number(f.referencia)) : '—'}
          </p>
        </div>
        <Historico f={f} />
      </div>
      {f.conferida_em ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted-foreground">
            Conferida por {f.conferida_por ?? '—'} em {formatarData(f.conferida_em.slice(0, 10))}
            {f.observacao ? ` — ${f.observacao}` : ''}
          </p>
          <Button size="sm" variant="fantasma" disabled={ocupado} onClick={() => rodar(false)}>
            <RotateCcw aria-hidden /> Voltar para a lista
          </Button>
        </div>
      ) : abrindo ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Observação (opcional)"
            placeholder="Observação (opcional), ex.: cliente parou de embarcar"
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            className="h-9 min-w-56 flex-1"
            maxLength={500}
          />
          <Button size="sm" disabled={ocupado} onClick={() => rodar(true)}>
            Confirmar
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secundario" onClick={() => setAbrindo(true)}>
            <CheckCircle2 aria-hidden /> Conferida, está certa
          </Button>
          {f.email_link && (
            <Button asChild size="sm" variant="fantasma">
              <a href={f.email_link} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden /> Abrir e-mail
              </a>
            </Button>
          )}
          <Button asChild size="sm" variant="fantasma">
            <Link href={`/apolices/${f.apolice_id}?aba=averbacoes`}>Corrigir na apólice</Link>
          </Button>
        </div>
      )}
    </Card>
  )
}

/** Aba "Divergências" do Faturamento: faturas com valor muito fora do normal da apólice. */
export function Divergencias({
  lista,
  mostrandoConferidas,
}: {
  lista: FaturaDivergente[]
  mostrandoConferidas: boolean
}) {
  const r = resumoDivergencias(lista)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Cada fatura é comparada com os meses anteriores da mesma apólice. Entram aqui as que
          vieram com até 35% do normal ou quase o triplo. No mês em que a vigência começa ou
          termina, a fatura é proporcional aos dias e o normal é ajustado na mesma proporção.
          Confira e marque as que estão certas.
        </p>
        <Button asChild size="sm" variant="fantasma">
          <Link href={`/faturamento?aba=divergencias${mostrandoConferidas ? '' : '&conferidas=1'}`}>
            {mostrandoConferidas ? 'Esconder conferidas' : 'Mostrar conferidas'}
          </Link>
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [r.pendentes, 'para conferir'],
          [r.abaixo, 'muito abaixo'],
          [r.acima, 'muito acima'],
          [r.clientes, 'clientes'],
        ].map(([v, rotulo]) => (
          <div key={rotulo} className="rounded-campo bg-muted px-4 py-3">
            <span className="block text-2xl font-semibold tabular-nums">{v}</span>
            <span className="text-muted-foreground block text-sm">{rotulo}</span>
          </div>
        ))}
      </div>
      {lista.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma fatura fora do padrão"
          descricao="Quando uma fatura vier muito diferente dos meses anteriores, ela aparece aqui e o corretor é avisado."
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Coluna
            titulo="Abaixo do normal"
            Icone={TrendingDown}
            cor="text-status-erro"
            vazio="Nenhuma fatura muito abaixo do normal."
            itens={lista.filter((f) => f.divergencia === 'abaixo')}
          />
          <Coluna
            titulo="Acima do normal"
            Icone={TrendingUp}
            cor="text-status-atencao"
            vazio="Nenhuma fatura muito acima do normal."
            itens={lista.filter((f) => f.divergencia === 'acima')}
          />
        </div>
      )}
    </div>
  )
}

function Coluna({
  titulo,
  Icone,
  cor,
  vazio,
  itens,
}: {
  titulo: string
  Icone: typeof TrendingDown
  cor: string
  vazio: string
  itens: FaturaDivergente[]
}) {
  return (
    <section className="space-y-3" aria-label={titulo}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Icone className={`size-4 ${cor}`} aria-hidden /> {titulo}
        <span className="text-muted-foreground text-sm font-normal tabular-nums">
          ({itens.length})
        </span>
      </h2>
      {itens.length === 0 ? (
        <p className="text-muted-foreground rounded-campo bg-muted px-4 py-3 text-sm">{vazio}</p>
      ) : (
        <ul className="space-y-3">
          {itens.map((f) => (
            <li key={f.id}>
              <Item f={f} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
