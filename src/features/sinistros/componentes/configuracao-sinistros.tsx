'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { CampoAtivo } from '@/features/cadastros/componentes/dialogo-cadastro'
import { cn } from '@/lib/utils'
import {
  excluirItemModelo,
  excluirTipoSinistro,
  moverItemModelo,
  salvarItemModelo,
  salvarTipoSinistro,
} from '../acoes'

type Opcao = { id: string; nome: string }
export type TipoConfig = {
  id: string
  nome: string
  ramos: string[]
  ordem: number
  ativo: boolean
}
export type ItemModelo = {
  id: string
  tipo_sinistro_id: string
  documento: string
  obrigatorio: boolean
  ordem: number
  ativo: boolean
}

function CamposTipo({
  tipo,
  ramos,
  erros,
}: {
  tipo?: TipoConfig
  ramos: Opcao[]
  erros: Record<string, string>
}) {
  const [marcados, setMarcados] = useState<string[]>(tipo?.ramos ?? [])
  return (
    <div className="space-y-4">
      <input type="hidden" name="ramos" value={JSON.stringify(marcados)} />
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <div className="space-y-1.5">
          <Label htmlFor="nome">Nome</Label>
          <Input
            id="nome"
            name="nome"
            defaultValue={tipo?.nome ?? ''}
            aria-invalid={erros.nome ? true : undefined}
          />
          {erros.nome && <p className="text-status-erro text-sm">{erros.nome}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ordem">Ordem</Label>
          <Input id="ordem" name="ordem" inputMode="numeric" defaultValue={tipo?.ordem ?? 100} />
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Sugerir para os ramos</legend>
        <div className="border-border rounded-campo flex max-h-48 flex-wrap gap-1.5 overflow-y-auto border p-2">
          {ramos.map((r) => {
            const marcado = marcados.includes(r.id)
            return (
              <label
                key={r.id}
                className="border-border has-[:checked]:border-azul-violeta has-[:checked]:bg-muted flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs"
              >
                <input
                  type="checkbox"
                  checked={marcado}
                  onChange={() =>
                    setMarcados((a) => (marcado ? a.filter((x) => x !== r.id) : [...a, r.id]))
                  }
                  className="accent-[var(--menu-ativo)]"
                />
                {r.nome}
              </label>
            )
          })}
        </div>
      </fieldset>
      <CampoAtivo marcado={tipo?.ativo ?? true} />
    </div>
  )
}

function ItemDoModelo({
  item,
  primeiro,
  ultimo,
}: {
  item: ItemModelo
  primeiro: boolean
  ultimo: boolean
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(item.documento)

  function executar(acao: () => Promise<{ erro?: string }>) {
    iniciar(async () => {
      const r = await acao()
      if (r.erro) toast.error(r.erro)
      else router.refresh()
    })
  }
  function salvar(obrigatorio = item.obrigatorio, documento = texto) {
    const fd = new FormData()
    fd.set('tipo_sinistro_id', item.tipo_sinistro_id)
    fd.set('documento', documento)
    if (obrigatorio) fd.set('obrigatorio', 'on')
    executar(async () => {
      const r = await salvarItemModelo(item.id, {}, fd)
      if (!r.erro) setEditando(false)
      return r
    })
  }

  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-2">
      {editando ? (
        <form
          className="flex min-w-56 flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            salvar()
          }}
        >
          <Input
            aria-label="Documento"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={160}
            autoFocus
          />
          <Button size="sm" type="submit" disabled={pendente || texto.trim().length < 2}>
            Salvar
          </Button>
        </form>
      ) : (
        <button
          type="button"
          className="min-w-0 flex-1 text-left text-sm hover:underline"
          onClick={() => setEditando(true)}
        >
          {item.documento}
        </button>
      )}
      <label className="flex min-h-9 items-center gap-1.5 text-xs">
        <input
          type="checkbox"
          checked={item.obrigatorio}
          disabled={pendente}
          onChange={(e) => salvar(e.target.checked, item.documento)}
          className="size-4 accent-[var(--menu-ativo)]"
        />
        Obrigatório
      </label>
      <Button
        size="sm"
        variant="fantasma"
        aria-label={`Subir ${item.documento}`}
        disabled={pendente || primeiro}
        onClick={() => executar(() => moverItemModelo(item.id, 'subir'))}
      >
        <ArrowUp aria-hidden />
      </Button>
      <Button
        size="sm"
        variant="fantasma"
        aria-label={`Descer ${item.documento}`}
        disabled={pendente || ultimo}
        onClick={() => executar(() => moverItemModelo(item.id, 'descer'))}
      >
        <ArrowDown aria-hidden />
      </Button>
      {!editando && (
        <Button
          size="sm"
          variant="fantasma"
          aria-label={`Editar ${item.documento}`}
          onClick={() => setEditando(true)}
        >
          <Pencil aria-hidden />
        </Button>
      )}
      <ConfirmarAcao
        titulo="Tirar do checklist padrão?"
        descricao={`${item.documento}. Os sinistros já abertos não mudam.`}
        textoConfirmar="Tirar"
        gatilho={
          <Button size="sm" variant="fantasma" aria-label={`Tirar ${item.documento}`}>
            <Trash2 aria-hidden />
          </Button>
        }
        aoConfirmar={async () => executar(() => excluirItemModelo(item.id))}
      />
    </li>
  )
}

function NovoItem({ tipoId }: { tipoId: string }) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [texto, setTexto] = useState('')
  const [obrigatorio, setObrigatorio] = useState(true)
  return (
    <li>
      <form
        className="flex flex-wrap items-center gap-2 px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData()
          fd.set('tipo_sinistro_id', tipoId)
          fd.set('documento', texto)
          if (obrigatorio) fd.set('obrigatorio', 'on')
          iniciar(async () => {
            const r = await salvarItemModelo(null, {}, fd)
            if (r.erro) toast.error(r.erro)
            else {
              setTexto('')
              router.refresh()
            }
          })
        }}
      >
        <Input
          aria-label="Novo documento"
          placeholder="Novo documento…"
          className="min-w-56 flex-1"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={160}
        />
        <label className="flex min-h-10 items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={obrigatorio}
            onChange={(e) => setObrigatorio(e.target.checked)}
            className="size-4 accent-[var(--menu-ativo)]"
          />
          Obrigatório
        </label>
        <Button
          size="sm"
          variant="contorno"
          type="submit"
          disabled={pendente || texto.trim().length < 2}
        >
          <Plus aria-hidden /> Adicionar
        </Button>
      </form>
    </li>
  )
}

export function ConfiguracaoSinistros({
  tipos,
  itens,
  ramos,
  ehAdmin,
}: {
  tipos: TipoConfig[]
  itens: ItemModelo[]
  ramos: Opcao[]
  ehAdmin: boolean
}) {
  const router = useRouter()
  const nomeRamo = (id: string) => ramos.find((r) => r.id === id)?.nome
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground max-w-2xl text-sm">
          O checklist de cada tipo é copiado para o sinistro quando ele é aberto. Mudanças aqui
          valem para os próximos sinistros; os já abertos podem ser ajustados na própria ficha.
        </p>
        <DialogoFormulario
          titulo="Novo tipo de sinistro"
          mensagemOk="Tipo criado."
          acao={salvarTipoSinistro.bind(null, null)}
          gatilho={
            <Button size="sm">
              <Plus aria-hidden /> Novo tipo
            </Button>
          }
        >
          {(estado) => <CamposTipo ramos={ramos} erros={estado.campos ?? {}} />}
        </DialogoFormulario>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {tipos.map((t) => {
          const doTipo = itens.filter((i) => i.tipo_sinistro_id === t.id)
          return (
            <Card key={t.id} className={cn('overflow-hidden p-0', !t.ativo && 'opacity-70')}>
              <header className="bg-muted/60 flex flex-wrap items-start gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">{t.nome}</h2>
                  <p className="text-muted-foreground text-xs">
                    {t.ramos.length
                      ? `Sugerido para: ${t.ramos.map(nomeRamo).filter(Boolean).join(', ')}`
                      : 'Sem ramo sugerido'}{' '}
                    · {doTipo.length} documento(s)
                  </p>
                </div>
                {!t.ativo && <Badge>Inativo</Badge>}
                <DialogoFormulario
                  titulo="Editar tipo"
                  mensagemOk="Tipo salvo."
                  acao={salvarTipoSinistro.bind(null, t.id)}
                  gatilho={
                    <Button size="sm" variant="fantasma" aria-label={`Editar ${t.nome}`}>
                      <Pencil aria-hidden />
                    </Button>
                  }
                >
                  {(estado) => <CamposTipo tipo={t} ramos={ramos} erros={estado.campos ?? {}} />}
                </DialogoFormulario>
                {ehAdmin && (
                  <ConfirmarAcao
                    titulo={`Excluir o tipo ${t.nome}?`}
                    descricao="O checklist padrão dele também sai. Sinistros já abertos continuam com o checklist que tinham."
                    textoConfirmar="Excluir tipo"
                    gatilho={
                      <Button size="sm" variant="fantasma" aria-label={`Excluir ${t.nome}`}>
                        <Trash2 aria-hidden />
                      </Button>
                    }
                    aoConfirmar={async () => {
                      const r = await excluirTipoSinistro(t.id)
                      if (r.erro) toast.error(r.erro)
                      else router.refresh()
                    }}
                  />
                )}
              </header>
              <ul className="divide-border divide-y">
                {doTipo.map((i, k) => (
                  <ItemDoModelo
                    key={i.id}
                    item={i}
                    primeiro={k === 0}
                    ultimo={k === doTipo.length - 1}
                  />
                ))}
                <NovoItem tipoId={t.id} />
              </ul>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
