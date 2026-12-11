'use client'

import { useOptimistic, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  Loader2,
  MoreHorizontal,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { mudarEtapa } from '../acoes'
import {
  deslocarMes,
  ETAPAS_RENOVACAO,
  MOTIVOS_PERDA,
  nomeMes,
  textoPrazo,
  TOM_ETAPA,
  tomPrazo,
  type EtapaRenovacao,
  type MotivoPerda,
} from '../esquemas'
import { DialogoMotivoPerda } from './motivo-perda'

export type LinhaRenovacao = {
  id: string
  apolice_id: string
  cliente_id: string
  cliente_nome: string
  numero_apolice: string | null
  seguradora: string
  ramo: string
  data_vencimento: string
  dias: number
  etapa: string
  motivo_perda: string | null
  nova_apolice_id: string | null
  premio_total: number
  comissao_total: number
  responsaveis: { id: string; nome: string }[]
}

type Opcao = { id: string; nome: string }

const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

const ETAPAS = Object.keys(ETAPAS_RENOVACAO) as EtapaRenovacao[]

function MenuEtapa({
  linha,
  aoMudar,
}: {
  linha: LinhaRenovacao
  aoMudar: (l: LinhaRenovacao, etapa: EtapaRenovacao) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="text-muted-foreground hover:bg-muted focus-visible:ring-azul-violeta flex size-9 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        aria-label={`Mudar a etapa da renovação de ${linha.cliente_nome}`}
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuLabel>Mover para</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ETAPAS.filter((e) => e !== linha.etapa).map((e) => (
          <DropdownMenuItem key={e} onSelect={() => aoMudar(linha, e)}>
            {ETAPAS_RENOVACAO[e]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/apolices/nova?renovar=${linha.apolice_id}`}>
            <RefreshCw /> Renovar (nova apólice)
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Responsaveis({ r }: { r: LinhaRenovacao }) {
  if (!r.responsaveis.length) return <span className="text-status-atencao">Sem responsável</span>
  return <>{r.responsaveis.map((p) => p.nome.split(' ')[0]).join(', ')}</>
}

function Cartao({
  r,
  aoMudar,
  arrastando,
  aoArrastar,
}: {
  r: LinhaRenovacao
  aoMudar: (l: LinhaRenovacao, etapa: EtapaRenovacao) => void
  arrastando: boolean
  aoArrastar: (id: string | null) => void
}) {
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', r.id)
        e.dataTransfer.effectAllowed = 'move'
        aoArrastar(r.id)
      }}
      onDragEnd={() => aoArrastar(null)}
      className={cn(
        'border-border bg-card rounded-campo cursor-grab border p-3 shadow-xs active:cursor-grabbing',
        arrastando && 'opacity-50',
      )}
      data-testid="cartao-renovacao"
    >
      <div className="flex items-start gap-2">
        <Link
          href={`/renovacoes/${r.id}`}
          className="min-w-0 flex-1 focus-visible:underline focus-visible:outline-none"
        >
          <p className="truncate text-sm font-medium">{r.cliente_nome}</p>
          <p className="text-muted-foreground truncate text-xs">
            {r.ramo} · {r.seguradora}
          </p>
        </Link>
        <MenuEtapa linha={r} aoMudar={aoMudar} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <Badge tom={tomPrazo(r.dias, r.etapa)}>{textoPrazo(r.dias)}</Badge>
        <span className="text-muted-foreground">{formatarData(r.data_vencimento)}</span>
      </div>
      <p className="text-muted-foreground mt-2 truncate text-xs">
        <Responsaveis r={r} />
      </p>
      <p className="mt-0.5 text-xs font-medium whitespace-nowrap tabular-nums">
        {formatarMoeda(r.premio_total)}
      </p>
      {r.etapa === 'perdida' && r.motivo_perda && (
        <p className="text-status-erro mt-1 text-xs">
          {MOTIVOS_PERDA[r.motivo_perda as MotivoPerda]}
        </p>
      )}
    </li>
  )
}

export function PainelRenovacoes({
  linhas,
  visao,
  mes,
  seguradoras,
  ramos,
  corretores,
}: {
  linhas: LinhaRenovacao[]
  visao: 'quadro' | 'lista'
  mes: string | null
  seguradoras: Opcao[]
  ramos: Opcao[]
  corretores: Opcao[]
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [carregando, iniciar] = useTransition()
  const [, iniciarMudanca] = useTransition()
  const [otimistas, aplicarOtimista] = useOptimistic(
    linhas,
    (atual, m: { id: string; etapa: string; motivo: string | null }) =>
      atual.map((l) => (l.id === m.id ? { ...l, etapa: m.etapa, motivo_perda: m.motivo } : l)),
  )
  const [perdendo, setPerdendo] = useState<LinhaRenovacao | null>(null)
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [alvo, setAlvo] = useState<string | null>(null)

  function aplicar(m: Record<string, string | null>) {
    const novo = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(m)) {
      if (v) novo.set(k, v)
      else novo.delete(k)
    }
    iniciar(() => router.replace(`${caminho}?${novo}`, { scroll: false }))
  }

  function salvar(l: LinhaRenovacao, etapa: EtapaRenovacao, motivo: MotivoPerda | null) {
    iniciarMudanca(async () => {
      aplicarOtimista({ id: l.id, etapa, motivo })
      const r = await mudarEtapa({ id: l.id, etapa, motivo_perda: motivo })
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(`${l.cliente_nome}: ${ETAPAS_RENOVACAO[etapa]}`)
        router.refresh()
      }
    })
  }

  function aoMudar(l: LinhaRenovacao, etapa: EtapaRenovacao) {
    if (l.etapa === etapa) return
    if (etapa === 'perdida') setPerdendo(l)
    else salvar(l, etapa, null)
  }

  const filtro = (chave: string, rotulo: string, opcoes: Opcao[]) => (
    <select
      aria-label={rotulo}
      className={classeSelect}
      value={params.get(chave) ?? ''}
      onChange={(e) => aplicar({ [chave]: e.target.value || null })}
    >
      <option value="">{rotulo}: todos</option>
      {opcoes.map((o) => (
        <option key={o.id} value={o.id}>
          {o.nome}
        </option>
      ))}
    </select>
  )

  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="border-border flex items-center rounded-full border">
          <Button
            variant="fantasma"
            size="sm"
            aria-label="Mês anterior"
            onClick={() => aplicar({ mes: deslocarMes(mes ?? hoje, -1) })}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <span className="min-w-40 text-center text-sm font-medium" aria-live="polite">
            {mes ? nomeMes(mes) : 'Todos os meses'}
          </span>
          <Button
            variant="fantasma"
            size="sm"
            aria-label="Próximo mês"
            onClick={() => aplicar({ mes: deslocarMes(mes ?? hoje, 1) })}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        {mes && (
          <Button variant="fantasma" size="sm" onClick={() => aplicar({ mes: null })}>
            Todos os meses
          </Button>
        )}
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
              onClick={() => aplicar({ visao: 'quadro' })}
            >
              <Columns3 aria-hidden /> Quadro
            </Button>
            <Button
              size="sm"
              variant={visao === 'lista' ? 'secundario' : 'fantasma'}
              aria-pressed={visao === 'lista'}
              onClick={() => aplicar({ visao: 'lista' })}
            >
              <List aria-hidden /> Lista
            </Button>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {filtro('corretor', 'Corretor', corretores)}
        {filtro('seguradora', 'Seguradora', seguradoras)}
        {filtro('ramo', 'Ramo', ramos)}
      </div>

      {otimistas.length === 0 ? (
        <EstadoVazio
          icone={RefreshCw}
          titulo="Nenhuma renovação aqui"
          descricao="As renovações aparecem sozinhas quando a apólice entra no prazo do ramo (45 dias; transporte e frota, 60)."
        />
      ) : visao === 'quadro' ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
          <div className="grid min-w-[72rem] grid-cols-6 gap-3">
            {ETAPAS.map((etapa) => {
              const doGrupo = otimistas.filter((l) => l.etapa === etapa)
              return (
                <section
                  key={etapa}
                  aria-label={ETAPAS_RENOVACAO[etapa]}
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
                    'bg-muted/60 rounded-cartao flex min-h-64 flex-col gap-2 p-2 transition-colors',
                    alvo === etapa && 'ring-azul-violeta bg-muted ring-2',
                  )}
                >
                  <header className="flex items-center justify-between px-1 py-1">
                    <Badge tom={TOM_ETAPA[etapa]}>{ETAPAS_RENOVACAO[etapa]}</Badge>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {doGrupo.length}
                    </span>
                  </header>
                  <ul className="flex flex-col gap-2">
                    {doGrupo.map((r) => (
                      <Cartao
                        key={r.id}
                        r={r}
                        aoMudar={aoMudar}
                        arrastando={arrastando === r.id}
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
          {otimistas.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <Link
                href={`/renovacoes/${r.id}`}
                className="min-w-0 flex-1 focus-visible:underline focus-visible:outline-none"
              >
                <p className="truncate font-medium">{r.cliente_nome}</p>
                <p className="text-muted-foreground truncate text-xs">
                  {[
                    `${r.ramo} · ${r.seguradora}`,
                    r.numero_apolice ? `Apólice ${r.numero_apolice}` : null,
                    `Vence ${formatarData(r.data_vencimento)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  <Responsaveis r={r} />
                </p>
              </Link>
              <div className="hidden text-right text-xs sm:block">
                <p className="tabular-nums">{formatarMoeda(r.premio_total)}</p>
                <Badge tom={tomPrazo(r.dias, r.etapa)}>{textoPrazo(r.dias)}</Badge>
              </div>
              <Badge tom={TOM_ETAPA[r.etapa as EtapaRenovacao] ?? 'neutro'}>
                {ETAPAS_RENOVACAO[r.etapa as EtapaRenovacao] ?? r.etapa}
              </Badge>
              <MenuEtapa linha={r} aoMudar={aoMudar} />
            </li>
          ))}
        </ul>
      )}

      <DialogoMotivoPerda
        key={perdendo?.id ?? 'nenhum'}
        aberto={!!perdendo}
        aoFechar={() => setPerdendo(null)}
        aoConfirmar={(motivo) => {
          if (perdendo) salvar(perdendo, 'perdida', motivo)
          setPerdendo(null)
        }}
      />
    </div>
  )
}
