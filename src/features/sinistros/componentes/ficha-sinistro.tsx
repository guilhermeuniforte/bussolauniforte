'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, FileText, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { urlDocumento } from '@/features/documentos/acoes'
import { MASCARAS } from '@/lib/br/mascaras'
import { moedaParaNumero } from '@/lib/br/validacoes'
import { formatarData } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import {
  adicionarItemChecklist,
  excluirItemChecklist,
  mudarEtapaSinistro,
  mudarItemChecklist,
  registrarAndamento,
} from '../acoes'
import {
  ETAPAS_FLUXO_SINISTRO,
  ETAPAS_SINISTRO,
  STATUS_CHECKLIST,
  progressoChecklist,
  type EtapaSinistro,
} from '../esquemas'

type Doc = {
  id: string
  nome: string
  versao_atual: number
  documento_versoes: { id: string; versao: number }[]
}

async function abrir(d: Doc) {
  const v = d.documento_versoes.find((x) => x.versao === d.versao_atual) ?? d.documento_versoes[0]
  if (!v) return
  const aba = window.open('', '_blank')
  const r = await urlDocumento(v.id)
  if ('url' in r && r.url) {
    if (aba) {
      aba.opener = null
      aba.location.href = r.url
    } else window.location.href = r.url
  } else {
    aba?.close()
    toast.error(r.erro ?? 'Não foi possível abrir.')
  }
}

export function ControlesSinistro({ id, etapa }: { id: string; etapa: EtapaSinistro }) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [dialogo, setDialogo] = useState<'negado' | 'indenizado' | null>(null)
  const [motivo, setMotivo] = useState('')
  const [valor, setValor] = useState('')

  function mudar(
    nova: EtapaSinistro,
    extra: { motivo_negativa?: string; valor_indenizado?: number | null } = {},
  ) {
    iniciar(async () => {
      const r = await mudarEtapaSinistro({ id, etapa: nova, ...extra })
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(`Etapa: ${ETAPAS_SINISTRO[nova]}`)
        router.refresh()
      }
    })
  }

  return (
    <Card className="space-y-3 p-5">
      <p className="text-muted-foreground text-sm">Etapa</p>
      <ol className="flex flex-wrap gap-2" aria-label="Etapas do sinistro">
        {ETAPAS_FLUXO_SINISTRO.map((e, i) => {
          const atual = e === etapa
          const passou = ETAPAS_FLUXO_SINISTRO.indexOf(etapa) > i
          return (
            <li key={e}>
              <button
                type="button"
                disabled={pendente || atual}
                aria-current={atual ? 'step' : undefined}
                onClick={() => (e === 'indenizado' ? setDialogo('indenizado') : mudar(e))}
                className={cn(
                  'focus-visible:ring-azul-violeta inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default',
                  atual
                    ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                    : passou
                      ? 'border-border bg-muted hover:bg-muted/70'
                      : 'border-border bg-card hover:bg-muted',
                )}
              >
                {passou && <Check className="size-3.5" aria-hidden />}
                {ETAPAS_SINISTRO[e]}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        {etapa !== 'negado' && (
          <Button
            size="sm"
            variant="contorno"
            disabled={pendente}
            onClick={() => setDialogo('negado')}
          >
            Negado pela seguradora
          </Button>
        )}
        {etapa !== 'encerrado' && (
          <Button
            size="sm"
            variant="fantasma"
            disabled={pendente}
            onClick={() => mudar('encerrado')}
          >
            Encerrar sem indenização
          </Button>
        )}
      </div>
      <Dialog open={!!dialogo} onOpenChange={(a) => !a && setDialogo(null)}>
        <DialogContent>
          <DialogTitle>
            {dialogo === 'negado' ? 'Sinistro negado' : 'Sinistro indenizado'}
          </DialogTitle>
          <DialogDescription>
            {dialogo === 'negado'
              ? 'Registre o motivo informado pela seguradora.'
              : 'Informe o valor pago ao cliente.'}
          </DialogDescription>
          <div className="mt-4 space-y-1.5">
            {dialogo === 'negado' ? (
              <>
                <Label htmlFor="motivo-negativa">Motivo</Label>
                <Textarea
                  id="motivo-negativa"
                  rows={3}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  maxLength={1000}
                />
              </>
            ) : (
              <>
                <Label htmlFor="valor-indenizado">Valor indenizado (R$)</Label>
                <Input
                  id="valor-indenizado"
                  inputMode="numeric"
                  value={valor}
                  onChange={(e) => setValor(MASCARAS.moeda(e.target.value))}
                />
              </>
            )}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="fantasma" onClick={() => setDialogo(null)}>
              Cancelar
            </Button>
            <Button
              variant={dialogo === 'negado' ? 'perigo' : 'default'}
              disabled={
                pendente || (dialogo === 'negado' ? !motivo.trim() : !moedaParaNumero(valor))
              }
              onClick={() => {
                if (dialogo === 'negado') mudar('negado', { motivo_negativa: motivo.trim() })
                else mudar('indenizado', { valor_indenizado: moedaParaNumero(valor) })
                setDialogo(null)
              }}
            >
              Confirmar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

export type ItemChecklist = {
  id: string
  documento: string
  obrigatorio: boolean
  status: string
  documento_id: string | null
  atualizado_em: string
  documentos: Doc | null
  autor: { nome: string } | null
}

export function ChecklistSinistro({
  sinistroId,
  itens,
  documentos,
}: {
  sinistroId: string
  itens: ItemChecklist[]
  documentos: Doc[]
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [novo, setNovo] = useState('')
  const [novoObrigatorio, setNovoObrigatorio] = useState(true)
  const p = progressoChecklist(itens)

  function executar(acao: () => Promise<{ erro?: string }>, ok?: string) {
    iniciar(async () => {
      const r = await acao()
      if (r.erro) toast.error(r.erro)
      else {
        if (ok) toast.success(ok)
        router.refresh()
      }
    })
  }

  return (
    <section aria-labelledby="titulo-checklist" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="titulo-checklist" className="font-semibold">
          Documentos do sinistro
        </h2>
        <p className="text-muted-foreground text-sm">
          {p.ok} de {p.total} recebidos
          {p.pendentesObrigatorios > 0 && (
            <span className="text-status-atencao">
              {' '}
              · {p.pendentesObrigatorios} obrigatório(s) pendente(s)
            </span>
          )}
        </p>
      </div>
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={p.percentual}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Documentos recebidos"
      >
        <div
          className="h-full rounded-full bg-[var(--menu-ativo)] transition-all"
          style={{ width: `${p.percentual}%` }}
        />
      </div>
      <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
        {itens.map((i) => (
          <li
            key={i.id}
            className={cn(
              'flex flex-wrap items-center gap-3 px-4 py-3',
              i.status === 'dispensado' && 'opacity-60',
            )}
          >
            <div className="min-w-0 flex-1">
              <p className={cn('text-sm font-medium', i.status === 'dispensado' && 'line-through')}>
                {i.documento}
                {!i.obrigatorio && (
                  <span className="text-muted-foreground font-normal"> (se houver)</span>
                )}
              </p>
              <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                {i.status !== 'pendente' && i.autor && (
                  <span>
                    {i.autor.nome.split(' ')[0]} em {formatarData(i.atualizado_em)}
                  </span>
                )}
                {i.documentos && (
                  <button
                    type="button"
                    onClick={() => abrir(i.documentos!)}
                    className="text-azul-violeta inline-flex items-center gap-1 hover:underline"
                  >
                    <FileText className="size-3.5" aria-hidden /> {i.documentos.nome}
                  </button>
                )}
              </p>
            </div>
            {documentos.length > 0 && !i.documento_id && i.status !== 'dispensado' && (
              <select
                aria-label={`Ligar arquivo a ${i.documento}`}
                className="border-border bg-background min-h-9 max-w-48 rounded-full border px-3 text-xs"
                value=""
                disabled={pendente}
                onChange={(e) =>
                  e.target.value &&
                  executar(
                    () =>
                      mudarItemChecklist(i.id, {
                        documento_id: e.target.value,
                        status: i.status === 'pendente' ? 'recebido' : i.status,
                      }),
                    'Arquivo ligado.',
                  )
                }
              >
                <option value="">Ligar arquivo…</option>
                {documentos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label={`Situação de ${i.documento}`}
              className={cn(
                'border-border bg-background min-h-9 rounded-full border px-3 text-xs font-medium',
                i.status === 'pendente' && 'text-status-atencao',
                i.status === 'enviado' && 'text-status-ok',
              )}
              value={i.status}
              disabled={pendente}
              onChange={(e) => executar(() => mudarItemChecklist(i.id, { status: e.target.value }))}
            >
              {Object.entries(STATUS_CHECKLIST).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </select>
            <ConfirmarAcao
              titulo="Tirar este documento do checklist?"
              descricao={i.documento}
              textoConfirmar="Tirar"
              gatilho={
                <Button size="sm" variant="fantasma" aria-label={`Tirar ${i.documento}`}>
                  <Trash2 aria-hidden />
                </Button>
              }
              aoConfirmar={async () => {
                const r = await excluirItemChecklist(i.id)
                if (r.erro) toast.error(r.erro)
                else router.refresh()
              }}
            />
          </li>
        ))}
        <li className="flex flex-wrap items-center gap-2 px-4 py-3">
          <Input
            aria-label="Novo documento"
            placeholder="Outro documento pedido pela seguradora…"
            className="min-w-56 flex-1"
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            maxLength={160}
          />
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={novoObrigatorio}
              onChange={(e) => setNovoObrigatorio(e.target.checked)}
              className="size-4 accent-[var(--menu-ativo)]"
            />
            Obrigatório
          </label>
          <Button
            size="sm"
            variant="contorno"
            disabled={pendente || novo.trim().length < 2}
            onClick={() =>
              executar(async () => {
                const r = await adicionarItemChecklist(sinistroId, novo, novoObrigatorio)
                if (!r.erro) setNovo('')
                return r
              })
            }
          >
            <Plus aria-hidden /> Adicionar
          </Button>
        </li>
      </ul>
    </section>
  )
}

export type Andamento = {
  id: string
  texto: string
  etapa: string | null
  criado_em: string
  perfis: { nome: string } | null
}

export function AndamentosSinistro({
  sinistroId,
  andamentos,
}: {
  sinistroId: string
  andamentos: Andamento[]
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [texto, setTexto] = useState('')
  const quando = (d: string) =>
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(d))
  return (
    <section aria-labelledby="titulo-andamentos" className="space-y-3">
      <h2 id="titulo-andamentos" className="font-semibold">
        Andamentos
      </h2>
      <div className="space-y-2">
        <Label htmlFor="andamento" className="sr-only">
          Novo andamento
        </Label>
        <Textarea
          id="andamento"
          rows={3}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex.: Vistoria agendada para 12/12; seguradora pediu o CT-e original."
          maxLength={3000}
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={pendente || texto.trim().length < 2}
            onClick={() =>
              iniciar(async () => {
                const r = await registrarAndamento(sinistroId, texto)
                if (r.erro) toast.error(r.erro)
                else {
                  setTexto('')
                  router.refresh()
                }
              })
            }
          >
            Registrar andamento
          </Button>
        </div>
      </div>
      <ol className="border-border space-y-4 border-l pl-4">
        {andamentos.map((a) => (
          <li key={a.id} className="relative">
            <span
              className="bg-azul-violeta absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full"
              aria-hidden
            />
            <p className="text-muted-foreground text-xs">
              {quando(a.criado_em)}
              {a.perfis && ` · ${a.perfis.nome.split(' ')[0]}`}
            </p>
            {a.etapa && (
              <p className="text-sm font-medium">
                {ETAPAS_SINISTRO[a.etapa as EtapaSinistro] ?? a.etapa}
              </p>
            )}
            <p className="text-sm whitespace-pre-line">{a.texto}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function DocumentosAnexos({ documentos }: { documentos: Doc[] }) {
  if (!documentos.length) return null
  return (
    <ul className="flex flex-wrap gap-2">
      {documentos.map((d) => (
        <li key={d.id}>
          <Button size="sm" variant="contorno" onClick={() => abrir(d)}>
            <FileText aria-hidden /> {d.nome}
          </Button>
        </li>
      ))}
    </ul>
  )
}
