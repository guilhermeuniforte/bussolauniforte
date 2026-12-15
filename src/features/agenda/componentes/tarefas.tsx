'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { CalendarClock, Plus, Repeat, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { EscolherCliente } from '@/features/apolices/componentes/formulario-apolice'
import { formatarData } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { excluirTarefa, mudarStatusTarefa, salvarTarefa, type EstadoAgenda } from '../acoes'
import {
  PRIORIDADES,
  RECORRENCIAS,
  ROTULO_GRUPO,
  STATUS_TAREFA,
  TOM_PRIORIDADE,
  agruparTarefas,
  grupoDaTarefa,
  type GrupoTarefas,
  type Prioridade,
} from '../esquemas'

type Opcao = { id: string; nome: string }
export type LinhaTarefa = {
  id: string
  titulo: string
  descricao: string | null
  responsavel_id: string
  prazo: string | null
  hora: string | null
  prioridade: string
  status: string
  cliente_id: string | null
  apolice_id: string | null
  oportunidade_id: string | null
  operacao_id: string | null
  compromisso_id: string | null
  recorrencia: string
  recorrencia_ate: string | null
  criado_por: string | null
  concluida_em: string | null
  responsavel: { id: string; nome: string } | null
  autor: { id: string; nome: string } | null
  clientes: { id: string; nome: string } | null
  compromissos: { id: string; titulo: string } | null
  /** Outras pessoas da tarefa, além do responsável (Módulo 29B). */
  tarefa_participantes?: { usuario_id: string }[]
}

/** Ligações fixas para uma tarefa nova (ex.: criada na ficha de um cliente ou numa reunião). */
export type VinculoTarefa = Partial<{
  cliente_id: string
  cliente_nome: string
  apolice_id: string
  oportunidade_id: string
  operacao_id: string
  compromisso_id: string
  responsavel_id: string
}>

const br = (v: string | null | undefined) => (v ? formatarData(v) : '')

/** Outras pessoas da tarefa: cada uma vê a tarefa na própria agenda e é avisada. */
function OutrasPessoas({
  corretores,
  iniciais,
}: {
  corretores: { id: string; nome: string }[]
  iniciais: string[]
}) {
  const [marcados, setMarcados] = useState<string[]>(iniciais)
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Outras pessoas (opcional)</legend>
      <input type="hidden" name="participantes" value={JSON.stringify(marcados)} />
      <div className="flex flex-wrap gap-2">
        {corretores.map((c) => {
          const marcado = marcados.includes(c.id)
          return (
            <label
              key={c.id}
              className={cn(
                'border-border flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm',
                marcado && 'bg-menu-ativo text-menu-ativo-texto border-transparent',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={marcado}
                onChange={() =>
                  setMarcados((a) => (marcado ? a.filter((x) => x !== c.id) : [...a, c.id]))
                }
              />
              {c.nome.split(' ')[0]}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function FormularioTarefa({
  tarefa,
  vinculo,
  corretores,
  usuarioId,
  aoSalvar,
}: {
  tarefa: LinhaTarefa | null
  vinculo: VinculoTarefa
  corretores: Opcao[]
  usuarioId: string
  aoSalvar: () => void
}) {
  const [estado, enviar, enviando] = useActionState<EstadoAgenda, FormData>(
    salvarTarefa.bind(null, tarefa?.id ?? null),
    {},
  )
  const [cliente, setCliente] = useState<Opcao | null>(
    tarefa?.clientes ??
      (vinculo.cliente_id ? { id: vinculo.cliente_id, nome: vinculo.cliente_nome ?? '' } : null),
  )
  const [recorrencia, setRecorrencia] = useState(tarefa?.recorrencia ?? 'nenhuma')
  const e = estado.campos ?? {}
  useEffect(() => {
    if (estado.ok) {
      toast.success(tarefa ? 'Tarefa salva.' : 'Tarefa criada.')
      aoSalvar()
    }
  }, [estado, tarefa, aoSalvar])

  const fixo = (campo: keyof VinculoTarefa) =>
    (tarefa ? (tarefa[campo as keyof LinhaTarefa] as string | null) : vinculo[campo]) ?? ''

  return (
    <form action={enviar} className="mt-4 space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      <input type="hidden" name="cliente_id" value={cliente?.id ?? ''} />
      <input type="hidden" name="apolice_id" value={fixo('apolice_id')} />
      <input type="hidden" name="oportunidade_id" value={fixo('oportunidade_id')} />
      <input type="hidden" name="operacao_id" value={fixo('operacao_id')} />
      <input type="hidden" name="compromisso_id" value={fixo('compromisso_id')} />
      <div className="space-y-1.5">
        <Label htmlFor="titulo">O que fazer</Label>
        <Input
          id="titulo"
          name="titulo"
          defaultValue={tarefa?.titulo ?? ''}
          autoFocus
          aria-invalid={e.titulo ? true : undefined}
        />
        {e.titulo && <p className="text-status-erro text-sm">{e.titulo}</p>}
      </div>
      <OutrasPessoas
        corretores={corretores}
        iniciais={(tarefa?.tarefa_participantes ?? []).map((p) => p.usuario_id)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          nome="responsavel_id"
          rotulo="Responsável"
          defaultValue={tarefa?.responsavel_id ?? vinculo.responsavel_id ?? usuarioId}
          erro={e.responsavel_id}
        >
          {corretores.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </CampoSelecao>
        <CampoSelecao
          nome="prioridade"
          rotulo="Prioridade"
          defaultValue={tarefa?.prioridade ?? 'normal'}
        >
          {Object.entries(PRIORIDADES).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </CampoSelecao>
        <CampoMascara
          nome="prazo"
          rotulo="Prazo"
          mascara="data"
          valorInicial={br(tarefa?.prazo)}
          erro={e.prazo}
        />
        <div className="space-y-1.5">
          <Label htmlFor="hora">Hora (opcional)</Label>
          <Input
            id="hora"
            name="hora"
            type="time"
            defaultValue={tarefa?.hora?.slice(0, 5) ?? ''}
            aria-invalid={e.hora ? true : undefined}
          />
          {e.hora && <p className="text-status-erro text-sm">{e.hora}</p>}
        </div>
        <CampoSelecao
          nome="recorrencia"
          rotulo="Repetir"
          value={recorrencia}
          onChange={(ev) => setRecorrencia(ev.target.value)}
        >
          {Object.entries(RECORRENCIAS).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </CampoSelecao>
        {recorrencia !== 'nenhuma' ? (
          <CampoMascara
            nome="recorrencia_ate"
            rotulo="Repetir até (opcional)"
            mascara="data"
            valorInicial={br(tarefa?.recorrencia_ate)}
            erro={e.recorrencia_ate}
          />
        ) : (
          <input type="hidden" name="recorrencia_ate" value="" />
        )}
        {tarefa ? (
          <CampoSelecao nome="status" rotulo="Situação" defaultValue={tarefa.status}>
            {Object.entries(STATUS_TAREFA).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
        ) : (
          <input type="hidden" name="status" value="aberta" />
        )}
      </div>
      <div className="space-y-1.5">
        <Label>Cliente (opcional)</Label>
        <EscolherCliente
          valor={cliente}
          aoEscolher={(c) => setCliente(c ? { id: c.id, nome: c.nome } : null)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="descricao">Detalhes</Label>
        <Textarea id="descricao" name="descricao" rows={3} defaultValue={tarefa?.descricao ?? ''} />
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : tarefa ? 'Salvar' : 'Criar tarefa'}
        </Button>
      </div>
    </form>
  )
}

export function DialogoTarefa({
  aberto,
  aoFechar,
  tarefa,
  vinculo = {},
  corretores,
  usuarioId,
  podeExcluir = false,
}: {
  aberto: boolean
  aoFechar: () => void
  tarefa: LinhaTarefa | null
  vinculo?: VinculoTarefa
  corretores: Opcao[]
  usuarioId: string
  podeExcluir?: boolean
}) {
  const router = useRouter()
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>{tarefa ? 'Tarefa' : 'Nova tarefa'}</DialogTitle>
        {tarefa?.autor && (
          <p className="text-muted-foreground text-sm">
            Criada por {tarefa.autor.nome}
            {tarefa.compromisso_id && tarefa.compromissos && (
              <>
                {' '}
                na reunião{' '}
                <Link href={`/agenda/${tarefa.compromisso_id}`} className="underline">
                  {tarefa.compromissos.titulo}
                </Link>
              </>
            )}
          </p>
        )}
        {aberto && (
          <FormularioTarefa
            key={tarefa?.id ?? 'nova'}
            tarefa={tarefa}
            vinculo={vinculo}
            corretores={corretores}
            usuarioId={usuarioId}
            aoSalvar={() => {
              aoFechar()
              router.refresh()
            }}
          />
        )}
        {tarefa && podeExcluir && (
          <div className="border-border mt-2 border-t pt-3">
            <ConfirmarAcao
              titulo="Excluir tarefa?"
              descricao="A tarefa some da lista. Para guardar o histórico, prefira mudar a situação para cancelada."
              textoConfirmar="Excluir tarefa"
              gatilho={
                <Button size="sm" variant="fantasma" className="text-status-erro">
                  <Trash2 aria-hidden /> Excluir tarefa
                </Button>
              }
              aoConfirmar={async () => {
                const r = await excluirTarefa(tarefa.id)
                if (r.erro) toast.error(r.erro)
                else {
                  aoFechar()
                  router.refresh()
                }
              }}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Caixinha para concluir/reabrir a tarefa (lista e calendário da agenda). */
export function CaixaConcluir({
  t,
  marcada,
  aoMarcar,
  className,
}: {
  t: Pick<LinhaTarefa, 'id' | 'titulo' | 'status' | 'recorrencia'>
  marcada: boolean
  aoMarcar: (v: boolean) => void
  className?: string
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  return (
    <input
      type="checkbox"
      className={cn('size-5 shrink-0 accent-[var(--menu-ativo)]', className)}
      aria-label={marcada ? `Reabrir ${t.titulo}` : `Concluir ${t.titulo}`}
      checked={marcada}
      disabled={pendente || t.status === 'cancelada'}
      onClick={(ev) => ev.stopPropagation()}
      onChange={(ev) => {
        const concluir = ev.target.checked
        aoMarcar(concluir)
        iniciar(async () => {
          const r = await mudarStatusTarefa(t.id, concluir ? 'concluida' : 'aberta')
          if (r.erro) {
            aoMarcar(!concluir)
            toast.error(r.erro)
          } else {
            if (concluir)
              toast.success(
                t.recorrencia !== 'nenhuma'
                  ? 'Concluída. A próxima já foi criada.'
                  : 'Tarefa concluída.',
              )
            router.refresh()
          }
        })
      }}
    />
  )
}

function ItemTarefa({
  t,
  hoje,
  aoAbrir,
  mostrarResponsavel,
}: {
  t: LinhaTarefa
  hoje: string
  aoAbrir: () => void
  mostrarResponsavel: boolean
}) {
  const [marcada, setMarcada] = useState(t.status === 'concluida')
  const atrasada = grupoDaTarefa(t, hoje) === 'atrasadas'
  return (
    <li
      className={cn('flex items-start gap-3 px-4 py-3', marcada && 'opacity-60')}
      data-testid="tarefa"
    >
      <CaixaConcluir t={t} marcada={marcada} aoMarcar={setMarcada} className="mt-1" />
      <button
        type="button"
        onClick={aoAbrir}
        className="min-w-0 flex-1 text-left focus-visible:underline focus-visible:outline-none"
      >
        <p className={cn('font-medium', marcada && 'line-through')}>{t.titulo}</p>
        <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {t.prazo && (
            <span
              className={cn(
                'inline-flex items-center gap-1',
                atrasada && !marcada && 'text-status-erro',
              )}
            >
              <CalendarClock className="size-3.5" aria-hidden />
              {formatarData(t.prazo)}
              {t.hora ? ` ${t.hora.slice(0, 5)}` : ''}
            </span>
          )}
          {t.recorrencia !== 'nenhuma' && (
            <span className="inline-flex items-center gap-1">
              <Repeat className="size-3.5" aria-hidden />{' '}
              {RECORRENCIAS[t.recorrencia as keyof typeof RECORRENCIAS]}
            </span>
          )}
          {t.clientes && <span>{t.clientes.nome}</span>}
          {mostrarResponsavel && t.responsavel && (
            <span>
              → {t.responsavel.nome.split(' ')[0]}
              {(t.tarefa_participantes?.length ?? 0) > 0 &&
                ` + ${t.tarefa_participantes!.length} pessoa${t.tarefa_participantes!.length > 1 ? 's' : ''}`}
            </span>
          )}
          {t.status === 'em_andamento' && <span>Em andamento</span>}
          {t.status === 'cancelada' && <span>Cancelada</span>}
        </p>
      </button>
      {t.prioridade !== 'normal' && (
        <Badge tom={TOM_PRIORIDADE[t.prioridade as Prioridade] ?? 'neutro'}>
          {PRIORIDADES[t.prioridade as Prioridade]}
        </Badge>
      )}
    </li>
  )
}

/** Lista de tarefas agrupada por prazo, com criação rápida e edição em janela. */
export function ListaTarefas({
  tarefas,
  corretores,
  usuarioId,
  hoje,
  vinculo = {},
  mostrarResponsavel = true,
  compacta = false,
  ehAdmin = false,
}: {
  tarefas: LinhaTarefa[]
  corretores: Opcao[]
  usuarioId: string
  hoje: string
  vinculo?: VinculoTarefa
  mostrarResponsavel?: boolean
  compacta?: boolean
  ehAdmin?: boolean
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [aberta, setAberta] = useState<LinhaTarefa | 'nova' | null>(() => {
    const id = params.get('tarefa')
    return (id && tarefas.find((t) => t.id === id)) || null
  })
  const grupos = agruparTarefas(tarefas, hoje)

  function fechar() {
    setAberta(null)
    if (params.get('tarefa')) {
      const novo = new URLSearchParams(params.toString())
      novo.delete('tarefa')
      router.replace(`${caminho}${novo.size ? `?${novo}` : ''}`, { scroll: false })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setAberta('nova')}>
          <Plus aria-hidden /> Nova tarefa
        </Button>
      </div>
      {tarefas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma tarefa"
          descricao="Crie tarefas para você ou para os colegas; quem recebe é avisado."
          className={compacta ? 'py-6' : undefined}
        />
      ) : (
        [...grupos.entries()]
          .filter(([, l]) => l.length)
          .map(([g, l]) => (
            <section key={g} aria-label={ROTULO_GRUPO[g]} className="space-y-2">
              <h3 className={cn('text-sm font-semibold', g === 'atrasadas' && 'text-status-erro')}>
                {ROTULO_GRUPO[g as GrupoTarefas]}{' '}
                <span className="text-muted-foreground font-normal">({l.length})</span>
              </h3>
              <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
                {l.map((t) => (
                  <ItemTarefa
                    key={t.id}
                    t={t}
                    hoje={hoje}
                    aoAbrir={() => setAberta(t)}
                    mostrarResponsavel={mostrarResponsavel}
                  />
                ))}
              </ul>
            </section>
          ))
      )}
      <DialogoTarefa
        aberto={!!aberta}
        aoFechar={fechar}
        tarefa={aberta === 'nova' ? null : aberta}
        vinculo={vinculo}
        corretores={corretores}
        usuarioId={usuarioId}
        podeExcluir={
          aberta !== null && aberta !== 'nova' && (aberta.criado_por === usuarioId || ehAdmin)
        }
      />
    </div>
  )
}
