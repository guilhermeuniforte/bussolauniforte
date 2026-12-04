'use client'

import { useOptimistic, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  CalendarClock,
  Columns3,
  FileText,
  List,
  Loader2,
  MoreHorizontal,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { mudarEtapaOportunidade } from '../acoes'
import {
  ETAPAS_FUNIL,
  MOTIVOS_PERDA_OPORTUNIDADE,
  TIPOS_FUNIL,
  TOM_FUNIL,
  textoFollowUp,
  totaisFunil,
  type EtapaFunil,
  type MotivoPerdaOportunidade,
} from '../esquemas'

export type LinhaFunil = {
  id: string
  origem: string
  tipo: string
  etapa: string
  cliente_id: string
  cliente_nome: string
  cliente_status: string
  corretores: { id: string; nome: string }[]
  ramo: string | null
  ramo_id: string | null
  titulo: string | null
  valor: number | null
  probabilidade: number | null
  data_prevista: string | null
  proximo_contato: string | null
  motivo_perda: string | null
  cotacoes: number
  apolice_id: string | null
  criado_em: string
  concluida_em: string | null
}

type Opcao = { id: string; nome: string }
const ETAPAS = Object.keys(ETAPAS_FUNIL) as EtapaFunil[]
const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'
const hrefDe = (l: LinhaFunil) =>
  l.origem === 'renovacao' ? `/renovacoes/${l.id}` : `/comercial/${l.id}`

function DialogoPerda({
  linha,
  aoFechar,
  aoConfirmar,
}: {
  linha: LinhaFunil | null
  aoFechar: () => void
  aoConfirmar: (m: MotivoPerdaOportunidade) => void
}) {
  const [motivo, setMotivo] = useState<MotivoPerdaOportunidade | ''>('')
  return (
    <Dialog open={!!linha} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent>
        <DialogTitle>Por que a oportunidade foi perdida?</DialogTitle>
        <DialogDescription>{linha?.cliente_nome}</DialogDescription>
        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Motivo</legend>
          {Object.entries(MOTIVOS_PERDA_OPORTUNIDADE).map(([v, r]) => (
            <label
              key={v}
              className="border-border has-[:checked]:border-azul-violeta has-[:checked]:bg-muted flex min-h-11 cursor-pointer items-center gap-3 rounded-full border px-4 text-sm"
            >
              <input
                type="radio"
                name="motivo"
                checked={motivo === v}
                onChange={() => setMotivo(v as MotivoPerdaOportunidade)}
                className="accent-[var(--menu-ativo)]"
              />
              {r}
            </label>
          ))}
        </fieldset>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button variant="perigo" disabled={!motivo} onClick={() => motivo && aoConfirmar(motivo)}>
            Marcar como perdida
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function DialogoGanhar({
  linha,
  aoFechar,
  aoSoMarcar,
}: {
  linha: { id: string; cliente_nome: string } | null
  aoFechar: () => void
  aoSoMarcar: () => void
}) {
  return (
    <Dialog open={!!linha} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent>
        <DialogTitle>Oportunidade ganha!</DialogTitle>
        <DialogDescription>
          {linha?.cliente_nome}: cadastre a apólice agora, já preenchida com a cotação escolhida.
        </DialogDescription>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="fantasma" onClick={aoSoMarcar}>
            Só marcar como ganha
          </Button>
          <Button asChild>
            <Link href={`/apolices/nova?oportunidade=${linha?.id}`}>
              <FileText aria-hidden /> Cadastrar a apólice
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Cartao({
  l,
  hoje,
  aoMudar,
  arrastando,
  aoArrastar,
}: {
  l: LinhaFunil
  hoje: string
  aoMudar: (l: LinhaFunil, e: EtapaFunil) => void
  arrastando: boolean
  aoArrastar: (id: string | null) => void
}) {
  const renovacao = l.origem === 'renovacao'
  const concluida = l.etapa === 'ganha' || l.etapa === 'perdida'
  const follow = renovacao || concluida ? null : textoFollowUp(l.proximo_contato, hoje)
  const atrasado = !!l.proximo_contato && l.proximo_contato < hoje
  return (
    <li
      draggable={!renovacao}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', l.id)
        aoArrastar(l.id)
      }}
      onDragEnd={() => aoArrastar(null)}
      className={cn(
        'border-border bg-card rounded-campo border p-3 shadow-xs',
        !renovacao && 'cursor-grab active:cursor-grabbing',
        arrastando && 'opacity-50',
      )}
      data-testid="cartao-oportunidade"
    >
      <div className="flex items-start gap-2">
        <Link
          href={hrefDe(l)}
          className="min-w-0 flex-1 focus-visible:underline focus-visible:outline-none"
        >
          <p className="truncate text-sm font-medium">{l.cliente_nome}</p>
          <p className="text-muted-foreground truncate text-xs">
            {[l.ramo, l.titulo && !renovacao ? l.titulo : null].filter(Boolean).join(' · ') ||
              'Sem ramo'}
          </p>
        </Link>
        {!renovacao && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="text-muted-foreground hover:bg-muted flex size-9 shrink-0 items-center justify-center rounded-full"
              aria-label={`Mudar a etapa de ${l.cliente_nome}`}
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56">
              <DropdownMenuLabel>Mover para</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {ETAPAS.filter((e) => e !== l.etapa).map((e) => (
                <DropdownMenuItem key={e} onSelect={() => aoMudar(l, e)}>
                  {ETAPAS_FUNIL[e]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        {l.tipo !== 'seguro_novo' && (
          <Badge tom={renovacao ? 'destaque' : 'neutro'}>
            {renovacao && <RefreshCw className="size-3" aria-hidden />}
            {TIPOS_FUNIL[l.tipo as keyof typeof TIPOS_FUNIL] ?? l.tipo}
          </Badge>
        )}
        {l.cliente_status === 'prospect' && <Badge>Prospect</Badge>}
        {l.cotacoes > 0 && <span className="text-muted-foreground">{l.cotacoes} cotação(ões)</span>}
      </div>
      {follow && (
        <p
          className={cn(
            'mt-1.5 flex items-center gap-1 text-xs',
            atrasado ? 'text-status-erro' : 'text-muted-foreground',
          )}
        >
          <CalendarClock className="size-3.5" aria-hidden /> {follow}
        </p>
      )}
      <p className="text-muted-foreground mt-1.5 flex justify-between gap-2 text-xs">
        <span className="truncate">{l.corretores.map((c) => c.nome.split(' ')[0]).join(', ')}</span>
        <span className="text-foreground font-medium whitespace-nowrap tabular-nums">
          {l.valor ? formatarMoeda(l.valor) : '—'}
        </span>
      </p>
      {l.etapa === 'perdida' && l.motivo_perda && (
        <p className="text-status-erro mt-1 text-xs">
          {MOTIVOS_PERDA_OPORTUNIDADE[l.motivo_perda as MotivoPerdaOportunidade] ?? l.motivo_perda}
        </p>
      )}
    </li>
  )
}

export function PainelFunil({
  linhas,
  visao,
  corretores,
  ramos,
  hoje,
}: {
  linhas: LinhaFunil[]
  visao: 'quadro' | 'lista'
  corretores: Opcao[]
  ramos: Opcao[]
  hoje: string
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [carregando, iniciar] = useTransition()
  const [, iniciarMudanca] = useTransition()
  const [otimistas, aplicar] = useOptimistic(linhas, (atual, m: { id: string; etapa: string }) =>
    atual.map((l) => (l.id === m.id ? { ...l, etapa: m.etapa } : l)),
  )
  const [perdendo, setPerdendo] = useState<LinhaFunil | null>(null)
  const [ganhando, setGanhando] = useState<LinhaFunil | null>(null)
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [alvo, setAlvo] = useState<string | null>(null)

  function filtrar(m: Record<string, string | null>) {
    const novo = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(m)) {
      if (v) novo.set(k, v)
      else novo.delete(k)
    }
    iniciar(() => router.replace(`${caminho}?${novo}`, { scroll: false }))
  }

  function salvar(l: LinhaFunil, etapa: EtapaFunil, motivo: MotivoPerdaOportunidade | null = null) {
    iniciarMudanca(async () => {
      aplicar({ id: l.id, etapa })
      const r = await mudarEtapaOportunidade({ id: l.id, etapa, motivo_perda: motivo })
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(`${l.cliente_nome}: ${ETAPAS_FUNIL[etapa]}`)
        router.refresh()
      }
    })
  }

  function aoMudar(l: LinhaFunil, etapa: EtapaFunil) {
    if (l.origem === 'renovacao' || l.etapa === etapa) return
    if (etapa === 'perdida') setPerdendo(l)
    else if (etapa === 'ganha') setGanhando(l)
    else salvar(l, etapa)
  }

  const { porEtapa, ponderado } = totaisFunil(otimistas)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Corretor"
          className={classeSelect}
          value={params.get('corretor') ?? ''}
          onChange={(e) => filtrar({ corretor: e.target.value || null })}
        >
          <option value="">Corretor: todos</option>
          {corretores.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        <select
          aria-label="Ramo"
          className={classeSelect}
          value={params.get('ramo') ?? ''}
          onChange={(e) => filtrar({ ramo: e.target.value || null })}
        >
          <option value="">Ramo: todos</option>
          {ramos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </select>
        <select
          aria-label="Tipo"
          className={classeSelect}
          value={params.get('tipo') ?? ''}
          onChange={(e) => filtrar({ tipo: e.target.value || null })}
        >
          <option value="">Tipo: todos</option>
          {Object.entries(TIPOS_FUNIL).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2 px-2 text-sm">
          <input
            type="checkbox"
            checked={params.get('renovacoes') !== 'nao'}
            onChange={(e) => filtrar({ renovacoes: e.target.checked ? null : 'nao' })}
            className="size-5 accent-[var(--menu-ativo)]"
          />
          Mostrar renovações
        </label>
        <div className="ml-auto flex items-center gap-2">
          {carregando && (
            <Loader2 className="text-muted-foreground size-4 animate-spin" aria-hidden />
          )}
          <div
            className="border-border flex rounded-full border p-1"
            role="group"
            aria-label="Visão"
          >
            <Button
              size="sm"
              variant={visao === 'quadro' ? 'secundario' : 'fantasma'}
              aria-pressed={visao === 'quadro'}
              onClick={() => filtrar({ visao: null })}
            >
              <Columns3 aria-hidden /> Quadro
            </Button>
            <Button
              size="sm"
              variant={visao === 'lista' ? 'secundario' : 'fantasma'}
              aria-pressed={visao === 'lista'}
              onClick={() => filtrar({ visao: 'lista' })}
            >
              <List aria-hidden /> Lista
            </Button>
          </div>
        </div>
      </div>
      <p className="text-muted-foreground text-sm">
        Em aberto, ponderado pela probabilidade:{' '}
        <strong className="text-foreground">{formatarMoeda(ponderado)}</strong>. Ganhas e perdidas
        dos últimos 60 dias.
      </p>

      {otimistas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma oportunidade aqui"
          descricao="Crie uma oportunidade ou veja as sugestões de venda cruzada na aba Carteira."
        />
      ) : visao === 'quadro' ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
          <div className="grid grid-cols-[repeat(7,minmax(15rem,1fr))] gap-3">
            {ETAPAS.map((etapa) => {
              const doGrupo = otimistas.filter((l) => l.etapa === etapa)
              const t = porEtapa.get(etapa)
              return (
                <section
                  key={etapa}
                  aria-label={ETAPAS_FUNIL[etapa]}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setAlvo(etapa)
                  }}
                  onDragLeave={() => setAlvo((a) => (a === etapa ? null : a))}
                  onDrop={(e) => {
                    e.preventDefault()
                    setAlvo(null)
                    const l = otimistas.find((x) => x.id === e.dataTransfer.getData('text/plain'))
                    if (l) aoMudar(l, etapa)
                  }}
                  className={cn(
                    'bg-muted/60 rounded-cartao flex min-h-64 flex-col gap-2 p-2',
                    alvo === etapa && 'ring-azul-violeta bg-muted ring-2',
                  )}
                >
                  <header className="space-y-0.5 px-1 py-1">
                    <div className="flex items-center justify-between">
                      <Badge tom={TOM_FUNIL[etapa]}>{ETAPAS_FUNIL[etapa]}</Badge>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {doGrupo.length}
                      </span>
                    </div>
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {formatarMoeda(t?.valor ?? 0)}
                    </p>
                  </header>
                  <ul className="flex flex-col gap-2">
                    {doGrupo.map((l) => (
                      <Cartao
                        key={l.id}
                        l={l}
                        hoje={hoje}
                        aoMudar={aoMudar}
                        arrastando={arrastando === l.id}
                        aoArrastar={setArrastando}
                      />
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        </div>
      ) : (
        <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
          {otimistas.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-4 py-3">
              <Link
                href={hrefDe(l)}
                className="min-w-0 flex-1 focus-visible:underline focus-visible:outline-none"
              >
                <p className="truncate font-medium">{l.cliente_nome}</p>
                <p className="text-muted-foreground truncate text-xs">
                  {[
                    TIPOS_FUNIL[l.tipo as keyof typeof TIPOS_FUNIL],
                    l.ramo,
                    l.corretores.map((c) => c.nome.split(' ')[0]).join(', '),
                    l.data_prevista ? `previsão ${formatarData(l.data_prevista)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </Link>
              <span className="hidden text-sm tabular-nums sm:block">
                {l.valor ? formatarMoeda(l.valor) : '—'}
              </span>
              <Badge tom={TOM_FUNIL[l.etapa as EtapaFunil] ?? 'neutro'}>
                {ETAPAS_FUNIL[l.etapa as EtapaFunil] ?? l.etapa}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      <DialogoPerda
        key={perdendo?.id ?? 'p'}
        linha={perdendo}
        aoFechar={() => setPerdendo(null)}
        aoConfirmar={(m) => {
          if (perdendo) salvar(perdendo, 'perdida', m)
          setPerdendo(null)
        }}
      />
      <DialogoGanhar
        linha={ganhando}
        aoFechar={() => setGanhando(null)}
        aoSoMarcar={() => {
          if (ganhando) salvar(ganhando, 'ganha')
          setGanhando(null)
        }}
      />
    </div>
  )
}
