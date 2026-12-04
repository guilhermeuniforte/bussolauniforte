'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Lightbulb, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { criarDaSugestao, excluirRegra, salvarRegra } from '../acoes'

type Opcao = { id: string; nome: string }
export type Sugestao = {
  regra_id: string
  regra: string
  cliente_id: string
  cliente_nome: string
  cliente_tipo: string
  ramo_sugerido_id: string
  ramo_sugerido: string
  corretor_id: string | null
  corretor: string | null
  ramos_atuais: string | null
}
export type Regra = {
  id: string
  nome: string
  tem_ramos: string[]
  nao_tem_ramos: string[]
  tipo_cliente: string | null
  ramo_sugerido_id: string
  ativo: boolean
}

function SeletorRamos({
  rotulo,
  ramos,
  valor,
  aoMudar,
}: {
  rotulo: string
  ramos: Opcao[]
  valor: string[]
  aoMudar: (v: string[]) => void
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{rotulo}</legend>
      <div className="border-border rounded-campo flex max-h-40 flex-wrap gap-1.5 overflow-y-auto border p-2">
        {ramos.map((r) => {
          const marcado = valor.includes(r.id)
          return (
            <label
              key={r.id}
              className="border-border has-[:checked]:border-azul-violeta has-[:checked]:bg-muted flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs"
            >
              <input
                type="checkbox"
                checked={marcado}
                onChange={() =>
                  aoMudar(marcado ? valor.filter((x) => x !== r.id) : [...valor, r.id])
                }
                className="accent-[var(--menu-ativo)]"
              />
              {r.nome}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function DialogoRegra({
  regra,
  ramos,
  aberto,
  aoFechar,
}: {
  regra: Regra | null
  ramos: Opcao[]
  aberto: boolean
  aoFechar: () => void
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [nome, setNome] = useState(regra?.nome ?? '')
  const [tem, setTem] = useState(regra?.tem_ramos ?? [])
  const [naoTem, setNaoTem] = useState(regra?.nao_tem_ramos ?? [])
  const [tipo, setTipo] = useState(regra?.tipo_cliente ?? '')
  const [sugerido, setSugerido] = useState(regra?.ramo_sugerido_id ?? '')
  const [ativo, setAtivo] = useState(regra?.ativo ?? true)

  function salvar() {
    iniciar(async () => {
      const r = await salvarRegra({
        id: regra?.id,
        nome,
        tem_ramos: tem,
        nao_tem_ramos: naoTem,
        tipo_cliente: tipo,
        ramo_sugerido_id: sugerido,
        ativo,
      })
      if (r.erro) toast.error(r.erro)
      else {
        toast.success('Regra salva.')
        aoFechar()
        router.refresh()
      }
    })
  }

  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>{regra ? 'Editar regra' : 'Nova regra de venda cruzada'}</DialogTitle>
        <DialogDescription>
          Clientes ativos que têm algum ramo da primeira lista e nenhum da segunda recebem a
          sugestão.
        </DialogDescription>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="regra-nome">Nome</Label>
            <Input
              id="regra-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Tem auto e não tem residencial"
            />
          </div>
          <SeletorRamos
            rotulo="Tem algum destes (vazio = qualquer cliente)"
            ramos={ramos}
            valor={tem}
            aoMudar={setTem}
          />
          <SeletorRamos
            rotulo="E não tem nenhum destes"
            ramos={ramos}
            valor={naoTem}
            aoMudar={setNaoTem}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoSelecao
              nome="regra-tipo"
              rotulo="Tipo de cliente"
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="pf">Pessoa física</option>
              <option value="pj">Empresa</option>
            </CampoSelecao>
            <CampoSelecao
              nome="regra-sugerido"
              rotulo="Sugerir o ramo"
              value={sugerido}
              onChange={(e) => setSugerido(e.target.value)}
            >
              <option value="">Escolha…</option>
              {ramos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </CampoSelecao>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
              className="size-5 accent-[var(--menu-ativo)]"
            />
            Regra ativa
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button disabled={pendente} onClick={salvar}>
            {pendente ? 'Salvando…' : 'Salvar regra'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function Carteira({
  sugestoes,
  regras,
  ramos,
}: {
  sugestoes: Sugestao[]
  regras: Regra[]
  ramos: Opcao[]
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [editando, setEditando] = useState<Regra | null | 'nova'>(null)
  const nomeRamo = (id: string) => ramos.find((r) => r.id === id)?.nome ?? '—'

  function criar(s: Sugestao) {
    iniciar(async () => {
      const r = await criarDaSugestao({
        cliente_id: s.cliente_id,
        ramo_id: s.ramo_sugerido_id,
        corretor_id: s.corretor_id,
        regra: s.regra,
      })
      if (r.erro || !r.id) toast.error(r.erro ?? 'Não foi possível criar.')
      else {
        toast.success(`Oportunidade criada: ${s.cliente_nome} · ${s.ramo_sugerido}`)
        router.push(`/comercial/${r.id}`)
      }
    })
  }

  const porRegra = new Map<string, Sugestao[]>()
  for (const s of sugestoes) porRegra.set(s.regra, [...(porRegra.get(s.regra) ?? []), s])

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
      <section aria-labelledby="titulo-sugestoes" className="space-y-3">
        <h2 id="titulo-sugestoes" className="flex items-center gap-2 font-semibold">
          <Lightbulb className="size-4" aria-hidden /> Sugestões de venda cruzada
          <span className="text-muted-foreground font-normal">({sugestoes.length})</span>
        </h2>
        <p className="text-muted-foreground text-sm">
          Clientes ativos sem o ramo sugerido e sem oportunidade aberta para ele. Ao criar, a
          oportunidade entra no funil como “Venda cruzada”.
        </p>
        {sugestoes.length === 0 ? (
          <EstadoVazio
            titulo="Nenhuma sugestão agora"
            descricao="Quando houver clientes que se encaixam nas regras, eles aparecem aqui."
          />
        ) : (
          [...porRegra.entries()].map(([regra, lista]) => (
            <Card key={regra} className="overflow-hidden p-0">
              <h3 className="bg-muted/60 px-4 py-2 text-sm font-medium">
                {regra} <span className="text-muted-foreground font-normal">· {lista.length}</span>
              </h3>
              <ul className="divide-border divide-y">
                {lista.map((s) => (
                  <li
                    key={`${s.cliente_id}-${s.ramo_sugerido_id}`}
                    className="flex flex-wrap items-center gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/clientes/${s.cliente_id}`}
                        className="font-medium hover:underline"
                      >
                        {s.cliente_nome}
                      </Link>
                      <p className="text-muted-foreground truncate text-xs">
                        Tem: {s.ramos_atuais || '—'}
                        {s.corretor ? ` · ${s.corretor}` : ''}
                      </p>
                    </div>
                    <Badge tom="destaque">{s.ramo_sugerido}</Badge>
                    <Button
                      size="sm"
                      variant="contorno"
                      disabled={pendente}
                      onClick={() => criar(s)}
                    >
                      <Plus aria-hidden /> Criar oportunidade
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          ))
        )}
      </section>

      <section aria-labelledby="titulo-regras" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="titulo-regras" className="font-semibold">
            Regras
          </h2>
          <Button size="sm" variant="contorno" onClick={() => setEditando('nova')}>
            <Plus aria-hidden /> Nova regra
          </Button>
        </div>
        <ul className="space-y-2">
          {regras.map((r) => (
            <li key={r.id} className="border-border bg-card rounded-campo border p-3 text-sm">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.nome}</p>
                  <p className="text-muted-foreground text-xs">
                    Sugere: {nomeRamo(r.ramo_sugerido_id)}
                  </p>
                </div>
                {!r.ativo && <Badge>Inativa</Badge>}
                <Button
                  size="sm"
                  variant="fantasma"
                  aria-label={`Editar ${r.nome}`}
                  onClick={() => setEditando(r)}
                >
                  <Pencil aria-hidden />
                </Button>
                <ConfirmarAcao
                  titulo="Excluir esta regra?"
                  descricao="As oportunidades já criadas por ela continuam no funil."
                  textoConfirmar="Excluir regra"
                  gatilho={
                    <Button size="sm" variant="fantasma" aria-label={`Excluir ${r.nome}`}>
                      <Trash2 aria-hidden />
                    </Button>
                  }
                  aoConfirmar={async () => {
                    const res = await excluirRegra(r.id)
                    if (res.erro) toast.error(res.erro)
                    else router.refresh()
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      {editando && (
        <DialogoRegra
          regra={editando === 'nova' ? null : editando}
          ramos={ramos}
          aberto
          aoFechar={() => setEditando(null)}
        />
      )}
    </div>
  )
}
