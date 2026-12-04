'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Ban, CheckCircle2, Pencil, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { cancelarParcela, darBaixa, reabrirParcela, salvarParcela } from '../acoes'
import { STATUS_PARCELA, TOM_PARCELA, type StatusParcela } from '../esquemas'

export type LinhaParcela = {
  id: string
  apolice_id: string
  cliente_id: string
  cliente_nome: string
  numero_apolice: string | null
  seguradora: string
  ramo: string
  origem: string
  origem_descricao: string
  numero: number
  qtd: number
  vencimento: string
  valor: number
  status: string
  data_pagamento: string | null
  editada: boolean
}

const hojeBr = () =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const isoParaBr = (v: string) => formatarData(v)
const centavos = (v: number) => String(Math.round(v * 100))

function Acoes({ p }: { p: LinhaParcela }) {
  const router = useRouter()
  const [ocupado, iniciar] = useTransition()
  const rodar = (f: () => Promise<{ erro?: string }>, ok: string) =>
    iniciar(async () => {
      const r = await f()
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(ok)
        router.refresh()
      }
    })
  const aberta = p.status === 'a_vencer' || p.status === 'atrasada'
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {aberta && (
        <Button
          size="sm"
          variant="fantasma"
          disabled={ocupado}
          aria-label={`Dar baixa na parcela ${p.numero}`}
          onClick={() => rodar(() => darBaixa([p.id], hojeBr()), 'Parcela paga.')}
        >
          <CheckCircle2 aria-hidden /> Paga
        </Button>
      )}
      {aberta && (
        <DialogoFormulario
          titulo={`Parcela ${p.numero}/${p.qtd}`}
          descricao={`${p.cliente_nome} · ${p.origem_descricao}`}
          mensagemOk="Parcela atualizada."
          acao={async (e, f) => {
            const r = await salvarParcela(e, f)
            if (r.ok) router.refresh()
            return r
          }}
          gatilho={
            <Button size="sm" variant="fantasma" aria-label={`Editar a parcela ${p.numero}`}>
              <Pencil aria-hidden />
            </Button>
          }
        >
          {(e) => (
            <>
              <input type="hidden" name="id" value={p.id} />
              <CampoMascara
                nome="vencimento"
                rotulo="Vencimento"
                mascara="data"
                valorInicial={isoParaBr(p.vencimento).replace(/\D/g, '')}
                erro={e.campos?.vencimento}
              />
              <CampoMascara
                nome="valor"
                rotulo="Valor"
                mascara="moeda"
                valorInicial={centavos(p.valor)}
                erro={e.campos?.valor}
              />
              <Campo nome="observacoes" rotulo="Observação" erro={e.campos?.observacoes} />
            </>
          )}
        </DialogoFormulario>
      )}
      {aberta && (
        <ConfirmarAcao
          titulo="Cancelar esta parcela?"
          descricao="Ela deixa de ser cobrada e some das parcelas em aberto."
          textoConfirmar="Cancelar parcela"
          aoConfirmar={() => rodar(() => cancelarParcela(p.id), 'Parcela cancelada.')}
          gatilho={
            <Button size="sm" variant="fantasma" aria-label={`Cancelar a parcela ${p.numero}`}>
              <Ban aria-hidden />
            </Button>
          }
        />
      )}
      {!aberta && (
        <Button
          size="sm"
          variant="fantasma"
          disabled={ocupado}
          aria-label={`Reabrir a parcela ${p.numero}`}
          onClick={() => rodar(() => reabrirParcela(p.id), 'Parcela reaberta.')}
        >
          <RotateCcw aria-hidden /> Reabrir
        </Button>
      )}
    </div>
  )
}

export function TabelaParcelas({
  linhas,
  mostrarCliente = true,
  nomeArquivo = 'parcelas',
  porPagina = 25,
}: {
  linhas: LinhaParcela[]
  mostrarCliente?: boolean
  nomeArquivo?: string
  porPagina?: number
}) {
  const router = useRouter()
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [dataBaixa, setDataBaixa] = useState(hojeBr())
  const [ocupado, iniciar] = useTransition()
  const abertas = linhas.filter((l) => l.status === 'a_vencer' || l.status === 'atrasada')

  const alternar = (id: string) =>
    setMarcadas((a) => {
      const n = new Set(a)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const colunas: ColunaTabela<LinhaParcela>[] = [
    {
      chave: 'marcar',
      titulo: '',
      valor: () => '',
      texto: () => '',
      ocultarNoCelular: true,
      celula: (p) =>
        p.status === 'a_vencer' || p.status === 'atrasada' ? (
          <input
            type="checkbox"
            aria-label={`Selecionar a parcela ${p.numero} de ${p.cliente_nome}`}
            checked={marcadas.has(p.id)}
            onChange={() => alternar(p.id)}
            className="size-5 accent-[var(--menu-ativo)]"
          />
        ) : null,
    },
    {
      chave: 'vencimento',
      titulo: 'Vencimento',
      valor: (p) => p.vencimento,
      texto: (p) => formatarData(p.vencimento),
      ordenavel: true,
    },
    ...(mostrarCliente
      ? [
          {
            chave: 'cliente',
            titulo: 'Cliente / apólice',
            valor: (p: LinhaParcela) => p.cliente_nome,
            texto: (p: LinhaParcela) =>
              `${p.cliente_nome} · ${p.numero_apolice ?? 's/ nº'} · ${p.seguradora}`,
            ordenavel: true,
            celula: (p: LinhaParcela) => (
              <Link href={`/apolices/${p.apolice_id}`} className="hover:underline">
                <span className="block font-medium">{p.cliente_nome}</span>
                <span className="text-muted-foreground block text-xs">
                  {p.ramo} · {p.seguradora} · {p.numero_apolice ?? 's/ nº'}
                </span>
              </Link>
            ),
          } satisfies ColunaTabela<LinhaParcela>,
        ]
      : []),
    {
      chave: 'parcela',
      titulo: 'Parcela',
      valor: (p) => `${p.origem_descricao} ${p.numero}/${p.qtd}`,
      celula: (p) => (
        <span>
          {p.origem_descricao} · {p.numero}/{p.qtd}
          {p.editada && <span className="text-muted-foreground text-xs"> (editada)</span>}
        </span>
      ),
    },
    {
      chave: 'valor',
      titulo: 'Valor',
      valor: (p) => p.valor,
      texto: (p) => formatarMoeda(p.valor),
      alinhar: 'direita',
      ordenavel: true,
    },
    {
      chave: 'status',
      titulo: 'Situação',
      valor: (p) => STATUS_PARCELA[p.status as StatusParcela] ?? p.status,
      celula: (p) => (
        <span className="space-y-0.5">
          <Badge tom={TOM_PARCELA[p.status as StatusParcela] ?? 'neutro'}>
            {STATUS_PARCELA[p.status as StatusParcela] ?? p.status}
          </Badge>
          {p.data_pagamento && (
            <span className="text-muted-foreground block text-xs">
              em {formatarData(p.data_pagamento)}
            </span>
          )}
        </span>
      ),
    },
    {
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      texto: () => '',
      celula: (p) => <Acoes p={p} />,
    },
  ]

  return (
    <div className="space-y-3">
      {abertas.length > 0 && (
        <div className="bg-muted/60 rounded-campo flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
          <Button
            size="sm"
            variant="fantasma"
            onClick={() =>
              setMarcadas((a) =>
                a.size === abertas.length ? new Set() : new Set(abertas.map((p) => p.id)),
              )
            }
          >
            {marcadas.size === abertas.length ? 'Desmarcar todas' : 'Marcar todas em aberto'}
          </Button>
          <span className="text-muted-foreground">{marcadas.size} selecionada(s)</span>
          <span className="ml-auto flex items-center gap-2">
            <label htmlFor="data-baixa" className="text-muted-foreground text-xs">
              Pagas em
            </label>
            <Input
              id="data-baixa"
              value={dataBaixa}
              onChange={(e) => setDataBaixa(e.target.value)}
              className="h-9 w-32"
              inputMode="numeric"
            />
            <Button
              size="sm"
              disabled={!marcadas.size || ocupado}
              onClick={() =>
                iniciar(async () => {
                  const r = await darBaixa([...marcadas], dataBaixa)
                  if (r.erro) toast.error(r.erro)
                  else {
                    toast.success(`${marcadas.size} parcela(s) paga(s).`)
                    setMarcadas(new Set())
                    router.refresh()
                  }
                })
              }
            >
              <CheckCircle2 aria-hidden /> Dar baixa
            </Button>
          </span>
        </div>
      )}
      <TabelaDados
        linhas={linhas}
        colunas={colunas}
        chaveLinha={(p) => p.id}
        porPagina={porPagina}
        buscaPlaceholder="Buscar cliente ou apólice…"
        nomeArquivo={nomeArquivo}
        tituloCartao={(p) => `${formatarData(p.vencimento)} · ${formatarMoeda(p.valor)}`}
        filtros={[
          {
            chave: 'status',
            titulo: 'Situação',
            opcoes: Object.values(STATUS_PARCELA).map((s) => ({ valor: s, rotulo: s })),
          },
        ]}
        vazio={<p className="text-muted-foreground py-6 text-center text-sm">Nenhuma parcela.</p>}
      />
    </div>
  )
}
