'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ListPlus, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { formatarNumero, formatarValorMeta, infoIndicador } from './formato'
import { cn } from '@/lib/utils'
import {
  alternarMetaAtiva,
  excluirLancamento,
  excluirMeta,
  lancamentosDaMeta,
  lancarNaMeta,
  salvarMeta,
  type EstadoMeta,
} from '../acoes'
import {
  INDICADORES,
  PERIODOS_META,
  agruparMetas,
  intervaloMeta,
  situacaoMeta,
  type PeriodoMeta,
} from '../esquemas'

type Opcao = { id: string; nome: string }
export type LinhaMeta = {
  id: string
  usuario_id: string | null
  usuario: string
  titulo: string | null
  indicador: string
  inicio: string
  fim: string
  valor_alvo: number
  realizado: number
  percentual: number
  esperado_hoje: number
  observacoes: string | null
  ativa: boolean
  criado_por: string | null
  criado_por_nome: string | null
}

const info = infoIndicador
const numero = { format: formatarNumero }
const valorCampo = (indicador: string, v: number) =>
  info(indicador).formato === 'moeda' ? formatarMoeda(v) : String(v).replace('.', ',')

function FormularioMeta({
  meta,
  usuarios,
  usuarioId,
  hoje,
  aoSalvar,
}: {
  meta: LinhaMeta | null
  usuarios: Opcao[]
  usuarioId: string
  hoje: string
  aoSalvar: () => void
}) {
  const [estado, enviar, enviando] = useActionState<EstadoMeta, FormData>(
    salvarMeta.bind(null, meta?.id ?? null),
    {},
  )
  const [indicador, setIndicador] = useState(meta?.indicador ?? 'comissao_prevista')
  const [periodo, setPeriodo] = useState<PeriodoMeta>(meta ? 'personalizado' : 'mes')
  const e = estado.campos ?? {}
  useEffect(() => {
    if (estado.ok) {
      toast.success(meta ? 'Meta salva.' : 'Meta criada.')
      aoSalvar()
    }
  }, [estado, meta, aoSalvar])
  const intervalo = periodo === 'personalizado' ? null : intervaloMeta(periodo, hoje)
  const moeda = info(indicador).formato === 'moeda'

  return (
    <form action={enviar} className="mt-4 space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          nome="usuario_id"
          rotulo="De quem é a meta"
          defaultValue={meta ? (meta.usuario_id ?? '') : usuarioId}
          erro={e.usuario_id}
        >
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nome}
            </option>
          ))}
          <option value="">Equipe toda</option>
        </CampoSelecao>
        <CampoSelecao
          nome="indicador"
          rotulo="O que medir"
          value={indicador}
          onChange={(ev) => setIndicador(ev.target.value)}
          erro={e.indicador}
        >
          {Object.entries(INDICADORES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.rotulo}
            </option>
          ))}
        </CampoSelecao>
      </div>
      <p className="text-muted-foreground -mt-2 text-sm">{info(indicador).ajuda}</p>
      <div className="space-y-1.5">
        <Label htmlFor="titulo">Nome da meta (opcional)</Label>
        <Input
          id="titulo"
          name="titulo"
          defaultValue={meta?.titulo ?? ''}
          placeholder={info(indicador).rotulo}
          aria-invalid={e.titulo ? true : undefined}
        />
        {e.titulo && <p className="text-status-erro text-sm">{e.titulo}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          nome="periodo"
          rotulo="Período"
          value={periodo}
          onChange={(ev) => setPeriodo(ev.target.value as PeriodoMeta)}
        >
          {Object.entries(PERIODOS_META).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </CampoSelecao>
        {moeda ? (
          <CampoMascara
            key="moeda"
            nome="valor_alvo"
            rotulo="Alvo"
            mascara="moeda"
            valorInicial={meta ? valorCampo(meta.indicador, Number(meta.valor_alvo)) : ''}
            erro={e.valor_alvo}
          />
        ) : (
          <div className="space-y-1.5" key="quantidade">
            <Label htmlFor="valor_alvo">Alvo</Label>
            <Input
              id="valor_alvo"
              name="valor_alvo"
              inputMode="decimal"
              defaultValue={meta ? valorCampo(meta.indicador, Number(meta.valor_alvo)) : ''}
              aria-invalid={e.valor_alvo ? true : undefined}
            />
            {e.valor_alvo && <p className="text-status-erro text-sm">{e.valor_alvo}</p>}
          </div>
        )}
      </div>
      {intervalo ? (
        <>
          <input type="hidden" name="inicio" value={intervalo.inicio} />
          <input type="hidden" name="fim" value={intervalo.fim} />
          <p className="text-muted-foreground text-sm">
            De {formatarData(intervalo.inicio)} a {formatarData(intervalo.fim)}.
          </p>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoMascara
            nome="inicio"
            rotulo="Início"
            mascara="data"
            valorInicial={meta ? formatarData(meta.inicio) : ''}
            erro={e.inicio}
          />
          <CampoMascara
            nome="fim"
            rotulo="Fim"
            mascara="data"
            valorInicial={meta ? formatarData(meta.fim) : ''}
            erro={e.fim}
          />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="observacoes">Observações</Label>
        <Textarea
          id="observacoes"
          name="observacoes"
          rows={2}
          defaultValue={meta?.observacoes ?? ''}
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : meta ? 'Salvar' : 'Criar meta'}
        </Button>
      </div>
    </form>
  )
}

export function DialogoMeta({
  aberto,
  aoFechar,
  meta,
  usuarios,
  usuarioId,
  hoje,
}: {
  aberto: boolean
  aoFechar: () => void
  meta: LinhaMeta | null
  usuarios: Opcao[]
  usuarioId: string
  hoje: string
}) {
  const router = useRouter()
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>{meta ? 'Editar meta' : 'Nova meta'}</DialogTitle>
        {aberto && (
          <FormularioMeta
            key={meta?.id ?? 'nova'}
            meta={meta}
            usuarios={usuarios}
            usuarioId={usuarioId}
            hoje={hoje}
            aoSalvar={() => {
              aoFechar()
              router.refresh()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Lancamento = Awaited<ReturnType<typeof lancamentosDaMeta>>[number]

function DialogoLancamentos({
  meta,
  aoFechar,
  usuarioId,
  ehAdmin,
  hoje,
}: {
  meta: LinhaMeta | null
  aoFechar: () => void
  usuarioId: string
  ehAdmin: boolean
  hoje: string
}) {
  const router = useRouter()
  const [lista, setLista] = useState<Lancamento[] | null>(null)
  // n conta os lançamentos feitos: muda a key do formulário para limpá-lo depois de lançar.
  const [estado, enviar, enviando] = useActionState<EstadoMeta & { n?: number }, FormData>(
    async (anterior, fd) => {
      if (!meta) return anterior
      const r = await lancarNaMeta(meta.id, anterior, fd)
      return { ...r, n: (anterior.n ?? 0) + (r.ok ? 1 : 0) }
    },
    {},
  )
  useEffect(() => {
    if (!meta) return
    let ativo = true
    lancamentosDaMeta(meta.id).then((l) => ativo && setLista(l))
    return () => {
      ativo = false
    }
  }, [meta, estado])
  useEffect(() => {
    if (estado.ok) {
      toast.success('Lançado.')
      router.refresh()
    }
  }, [estado, router])
  const e = estado.campos ?? {}
  return (
    <Dialog open={!!meta} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogTitle>Lançamentos — {meta?.titulo ?? 'meta'}</DialogTitle>
        <form key={estado.n ?? 0} action={enviar} className="mt-4 space-y-3" noValidate>
          {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <CampoMascara
              nome="data"
              rotulo="Data"
              mascara="data"
              valorInicial={formatarData(hoje)}
              erro={e.data}
            />
            <div className="space-y-1.5">
              <Label htmlFor="valor">Quantidade</Label>
              <Input
                id="valor"
                name="valor"
                inputMode="decimal"
                defaultValue="1"
                aria-invalid={e.valor ? true : undefined}
              />
              {e.valor && <p className="text-status-erro text-sm">{e.valor}</p>}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="descricao">Descrição (opcional)</Label>
            <Input id="descricao" name="descricao" />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={enviando}>
              <Plus aria-hidden /> {enviando ? 'Lançando…' : 'Lançar'}
            </Button>
          </div>
        </form>
        <div className="border-border mt-4 border-t pt-3">
          {lista === null ? (
            <p className="text-muted-foreground text-sm">Carregando…</p>
          ) : lista.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhum lançamento ainda.</p>
          ) : (
            <ul className="divide-border divide-y text-sm">
              {lista.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2">
                  <span className="w-24 shrink-0 tabular-nums">{formatarData(l.data)}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {l.descricao ?? '—'}
                    <span className="text-muted-foreground"> · {l.perfis?.nome ?? ''}</span>
                  </span>
                  <span className="font-medium tabular-nums">{numero.format(Number(l.valor))}</span>
                  {(l.usuario_id === usuarioId || ehAdmin) && (
                    <Button
                      size="sm"
                      variant="fantasma"
                      aria-label="Excluir lançamento"
                      onClick={async () => {
                        const r = await excluirLancamento(l.id)
                        if (r.erro) toast.error(r.erro)
                        else {
                          setLista((x) => x?.filter((y) => y.id !== l.id) ?? null)
                          router.refresh()
                        }
                      }}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function CartaoMeta({
  m,
  hoje,
  podeExcluir,
  aoEditar,
  aoLancar,
}: {
  m: LinhaMeta
  hoje: string
  podeExcluir: boolean
  aoEditar: () => void
  aoLancar: () => void
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const realizado = Number(m.realizado)
  const alvo = Number(m.valor_alvo)
  const esperado = Number(m.esperado_hoje)
  const s = situacaoMeta({
    realizado,
    valor_alvo: alvo,
    esperado_hoje: esperado,
    inicio: m.inicio,
    fim: m.fim,
    hoje,
  })
  const pct = Math.min(100, Math.max(0, (realizado / alvo) * 100))
  const marca = Math.min(100, (esperado / alvo) * 100)
  return (
    <Card className={cn('flex flex-col gap-3 p-5', !m.ativa && 'opacity-60')} data-testid="meta">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-estrutura font-semibold">{m.titulo ?? info(m.indicador).rotulo}</h3>
          <p className="text-muted-foreground text-xs">
            {m.titulo ? `${info(m.indicador).rotulo} · ` : ''}
            {formatarData(m.inicio)} a {formatarData(m.fim)}
          </p>
        </div>
        <Badge tom={m.ativa ? s.tom : 'neutro'}>{m.ativa ? s.rotulo : 'Pausada'}</Badge>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tabular-nums">
            {formatarValorMeta(m.indicador, realizado)}
          </span>
          <span className="text-muted-foreground text-sm tabular-nums">
            de {formatarValorMeta(m.indicador, alvo)}
          </span>
        </div>
        <div
          className="bg-muted relative mt-2 h-3 overflow-hidden rounded-full"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pct)}
          aria-label={`${String(Number(m.percentual)).replace('.', ',')}% da meta`}
        >
          <div
            className={cn(
              'h-full rounded-full',
              s.tom === 'ok'
                ? 'bg-status-ok'
                : s.tom === 'erro'
                  ? 'bg-status-erro'
                  : s.tom === 'atencao'
                    ? 'bg-status-atencao'
                    : 'bg-[var(--menu-ativo)]',
            )}
            style={{ width: `${pct}%` }}
          />
          {hoje >= m.inicio && hoje <= m.fim && marca < 100 && (
            <span
              aria-hidden
              className="bg-foreground/60 absolute top-0 h-full w-0.5"
              style={{ left: `${marca}%` }}
              title="Onde deveria estar hoje"
            />
          )}
        </div>
        <p className="text-muted-foreground mt-1.5 text-xs">
          {String(Number(m.percentual)).replace('.', ',')}%
          {hoje >= m.inicio && hoje <= m.fim && realizado < alvo && (
            <> · o esperado para hoje era {formatarValorMeta(m.indicador, esperado)}</>
          )}
          {m.ativa && realizado > 0 && s.projecao !== null && realizado < alvo && (
            <> · no ritmo atual, termina com {formatarValorMeta(m.indicador, s.projecao)}</>
          )}
        </p>
      </div>
      {m.observacoes && <p className="text-sm">{m.observacoes}</p>}
      <div className="border-border mt-auto flex flex-wrap items-center gap-1 border-t pt-2">
        <span className="text-muted-foreground mr-auto text-xs">
          Definida por {m.criado_por_nome?.split(' ')[0] ?? '—'}
        </span>
        {m.indicador === 'manual' && (
          <Button size="sm" variant="fantasma" onClick={aoLancar}>
            <ListPlus aria-hidden /> Lançar
          </Button>
        )}
        <Button
          size="sm"
          variant="fantasma"
          onClick={aoEditar}
          aria-label={`Editar ${m.titulo ?? 'meta'}`}
        >
          <Pencil aria-hidden /> Editar
        </Button>
        <Button
          size="sm"
          variant="fantasma"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await alternarMetaAtiva(m.id, !m.ativa)
              if (r.erro) toast.error(r.erro)
              else router.refresh()
            })
          }
        >
          {m.ativa ? 'Pausar' : 'Reativar'}
        </Button>
        {podeExcluir && (
          <ConfirmarAcao
            titulo="Excluir meta?"
            descricao="A meta e os lançamentos dela somem. Para guardar o histórico, prefira pausar."
            textoConfirmar="Excluir meta"
            gatilho={
              <Button
                size="sm"
                variant="fantasma"
                className="text-status-erro"
                aria-label="Excluir meta"
              >
                <Trash2 aria-hidden />
              </Button>
            }
            aoConfirmar={async () => {
              const r = await excluirMeta(m.id)
              if (r.erro) toast.error(r.erro)
              else router.refresh()
            }}
          />
        )}
      </div>
    </Card>
  )
}

export function PainelMetas({
  metas,
  usuarios,
  usuarioId,
  ehAdmin,
  hoje,
}: {
  metas: LinhaMeta[]
  usuarios: Opcao[]
  usuarioId: string
  ehAdmin: boolean
  hoje: string
}) {
  const [editando, setEditando] = useState<LinhaMeta | null | undefined>(undefined)
  const [lancando, setLancando] = useState<LinhaMeta | null>(null)
  const grupos = agruparMetas(metas, usuarioId)
  return (
    <div className="space-y-8">
      <div className="flex justify-end">
        <Button onClick={() => setEditando(null)}>
          <Plus aria-hidden /> Nova meta
        </Button>
      </div>
      {grupos.length === 0 ? (
        <EstadoVazio
          icone={Target}
          titulo="Nenhuma meta por aqui"
          descricao="Defina metas para você, para um colega ou para a equipe toda. O progresso é calculado sozinho a partir do sistema."
        />
      ) : (
        grupos.map((g) => (
          <section key={g.chave} aria-label={g.titulo} className="space-y-3">
            <h2 className="text-estrutura text-lg font-semibold">
              {g.chave === usuarioId ? `${g.titulo} (você)` : g.titulo}
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {g.metas.map((m) => (
                <CartaoMeta
                  key={m.id}
                  m={m}
                  hoje={hoje}
                  podeExcluir={ehAdmin || m.criado_por === usuarioId}
                  aoEditar={() => setEditando(m)}
                  aoLancar={() => setLancando(m)}
                />
              ))}
            </div>
          </section>
        ))
      )}
      <DialogoMeta
        aberto={editando !== undefined}
        aoFechar={() => setEditando(undefined)}
        meta={editando ?? null}
        usuarios={usuarios}
        usuarioId={usuarioId}
        hoje={hoje}
      />
      <DialogoLancamentos
        meta={lancando}
        aoFechar={() => setLancando(null)}
        usuarioId={usuarioId}
        ehAdmin={ehAdmin}
        hoje={hoje}
      />
    </div>
  )
}
