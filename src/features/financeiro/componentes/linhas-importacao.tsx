'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { EyeOff, Link2, RotateCw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { comissoesEmAberto, resolverLinha } from '../acoes'
import { competenciaTexto } from './tabela-comissoes'

export type LinhaConferencia = {
  id: string
  linha: number
  numero_apolice: string | null
  numero_endosso: string | null
  parcela: number | null
  valor: number
  data_pagamento: string | null
  cliente: string | null
  status: string
  observacao: string | null
  comissao: {
    apolice_id: string
    cliente: string
    esperado: number
  } | null
}

const STATUS: Record<string, { rotulo: string; tom: TomStatus }> = {
  casada: { rotulo: 'Conferida', tom: 'ok' },
  divergente: { rotulo: 'Com diferença', tom: 'atencao' },
  pendente: { rotulo: 'Para revisar', tom: 'erro' },
  ignorada: { rotulo: 'Ignorada', tom: 'neutro' },
}

function Vincular({ l }: { l: LinhaConferencia }) {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [termo, setTermo] = useState(l.numero_apolice ?? l.cliente ?? '')
  const [opcoes, setOpcoes] = useState<Awaited<ReturnType<typeof comissoesEmAberto>>>([])
  const [buscou, setBuscou] = useState(false)
  const [ocupado, iniciar] = useTransition()
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button size="sm" variant="fantasma" aria-label={`Vincular a linha ${l.linha}`}>
          <Link2 aria-hidden /> Vincular
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogTitle>Vincular a uma comissão</DialogTitle>
        <DialogDescription className="mt-1">
          Linha {l.linha}: apólice {l.numero_apolice ?? '—'} · {formatarMoeda(l.valor)}
        </DialogDescription>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            iniciar(async () => {
              setOpcoes(await comissoesEmAberto(termo))
              setBuscou(true)
            })
          }}
        >
          <Input
            aria-label="Buscar por cliente ou nº da apólice"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Cliente ou nº da apólice"
          />
          <Button type="submit" variant="contorno" disabled={ocupado}>
            <Search aria-hidden /> Buscar
          </Button>
        </form>
        <ul className="divide-border mt-3 max-h-80 divide-y overflow-y-auto">
          {opcoes.map((o) => (
            <li key={o.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{o.rotulo}</span>
                <span className="text-muted-foreground text-xs">
                  {competenciaTexto(o.competencia)} · esperado {formatarMoeda(o.valor_corretora)}
                </span>
              </span>
              <Button
                size="sm"
                disabled={ocupado}
                onClick={() =>
                  iniciar(async () => {
                    const r = await resolverLinha(l.id, 'vincular', o.id)
                    if (r.erro) toast.error(r.erro)
                    else {
                      toast.success('Linha vinculada.')
                      setAberto(false)
                      router.refresh()
                    }
                  })
                }
              >
                Escolher
              </Button>
            </li>
          ))}
          {buscou && !opcoes.length && (
            <li className="text-muted-foreground py-4 text-center text-sm">
              Nenhuma comissão em aberto encontrada. Confira se a apólice está cadastrada.
            </li>
          )}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

function Acoes({ l, ativa }: { l: LinhaConferencia; ativa: boolean }) {
  const router = useRouter()
  const [ocupado, iniciar] = useTransition()
  if (!ativa || l.status !== 'pendente') return null
  const rodar = (acao: 'ignorar' | 'tentar', ok: string) =>
    iniciar(async () => {
      const r = await resolverLinha(l.id, acao)
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(ok)
        router.refresh()
      }
    })
  return (
    <div className="flex flex-wrap justify-end gap-1">
      <Vincular l={l} />
      <Button
        size="sm"
        variant="fantasma"
        disabled={ocupado}
        aria-label={`Tentar de novo a linha ${l.linha}`}
        onClick={() => rodar('tentar', 'Conferida de novo.')}
      >
        <RotateCw aria-hidden />
      </Button>
      <Button
        size="sm"
        variant="fantasma"
        disabled={ocupado}
        aria-label={`Ignorar a linha ${l.linha}`}
        onClick={() => rodar('ignorar', 'Linha ignorada.')}
      >
        <EyeOff aria-hidden />
      </Button>
    </div>
  )
}

export function LinhasImportacao({
  linhas,
  ativa,
}: {
  linhas: LinhaConferencia[]
  ativa: boolean
}) {
  const colunas: ColunaTabela<LinhaConferencia>[] = [
    { chave: 'linha', titulo: 'Linha', valor: (l) => l.linha, ordenavel: true },
    {
      chave: 'apolice',
      titulo: 'Apólice no arquivo',
      valor: (l) => l.numero_apolice ?? '',
      texto: (l) =>
        [
          l.numero_apolice,
          l.numero_endosso ? `end. ${l.numero_endosso}` : null,
          l.parcela ? `parc. ${l.parcela}` : null,
          l.cliente,
        ]
          .filter(Boolean)
          .join(' · '),
      celula: (l) => (
        <span>
          <span className="block font-medium">{l.numero_apolice}</span>
          <span className="text-muted-foreground block text-xs">
            {[
              l.numero_endosso ? `endosso ${l.numero_endosso}` : null,
              l.parcela ? `parcela ${l.parcela}` : null,
              l.cliente,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
      ),
    },
    {
      chave: 'valor',
      titulo: 'Valor',
      valor: (l) => l.valor,
      texto: (l) => formatarMoeda(l.valor),
      alinhar: 'direita',
      ordenavel: true,
      celula: (l) => (
        <span>
          {formatarMoeda(l.valor)}
          {l.data_pagamento && (
            <span className="text-muted-foreground block text-xs">
              {formatarData(l.data_pagamento)}
            </span>
          )}
        </span>
      ),
    },
    {
      chave: 'comissao',
      titulo: 'Comissão no sistema',
      valor: (l) => l.comissao?.cliente ?? '',
      celula: (l) =>
        l.comissao ? (
          <Link href={`/apolices/${l.comissao.apolice_id}`} className="hover:underline">
            <span className="block">{l.comissao.cliente}</span>
            <span className="text-muted-foreground block text-xs">
              esperado {formatarMoeda(l.comissao.esperado)}
            </span>
          </Link>
        ) : (
          <span className="text-muted-foreground text-xs">{l.observacao ?? '—'}</span>
        ),
    },
    {
      chave: 'status',
      titulo: 'Situação',
      valor: (l) => STATUS[l.status]?.rotulo ?? l.status,
      celula: (l) => (
        <Badge tom={STATUS[l.status]?.tom ?? 'neutro'}>
          {STATUS[l.status]?.rotulo ?? l.status}
        </Badge>
      ),
    },
    {
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      texto: () => '',
      celula: (l) => <Acoes l={l} ativa={ativa} />,
    },
  ]
  return (
    <TabelaDados
      linhas={linhas}
      colunas={colunas}
      chaveLinha={(l) => l.id}
      porPagina={50}
      buscaPlaceholder="Buscar apólice ou cliente…"
      nomeArquivo="conferencia"
      tituloCartao={(l) => `Linha ${l.linha} · ${formatarMoeda(l.valor)}`}
      filtros={[
        {
          chave: 'status',
          titulo: 'Situação',
          opcoes: Object.values(STATUS).map((s) => ({ valor: s.rotulo, rotulo: s.rotulo })),
        },
      ]}
    />
  )
}
