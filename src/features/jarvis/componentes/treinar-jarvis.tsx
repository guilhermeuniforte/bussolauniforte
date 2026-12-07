'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { GraduationCap, Pencil, Trash2, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { descartarNaoEntendida, excluirAtalho, salvarAtalho, type EstadoAtalho } from '../acoes'
import { EXEMPLOS } from '../interpretar'

export type AtalhoLinha = {
  id: string
  frase: string
  comando: string
  usuario_id: string | null
  usos: number
}
export type NaoEntendida = { id: string; frase: string; vezes: number; ultima_vez: string }

function Formulario({
  atalho,
  fraseInicial,
  aoSalvar,
  aoCancelar,
}: {
  atalho: AtalhoLinha | null
  fraseInicial: string
  aoSalvar: () => void
  aoCancelar?: () => void
}) {
  const [estado, enviar, enviando] = useActionState<EstadoAtalho, FormData>(
    salvarAtalho.bind(null, atalho?.id ?? null),
    {},
  )
  const e = estado.campos ?? {}
  useEffect(() => {
    if (estado.ok) {
      toast.success(atalho ? 'Atalho salvo.' : 'Atalho ensinado ao Jarvis.')
      aoSalvar()
    }
  }, [estado, atalho, aoSalvar])
  return (
    <form action={enviar} className="space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="frase">Quando eu disser…</Label>
          <Input
            id="frase"
            name="frase"
            defaultValue={atalho?.frase ?? fraseInicial}
            placeholder="Ex.: como está minha manhã"
            aria-invalid={e.frase ? true : undefined}
          />
          {e.frase && <p className="text-status-erro text-sm">{e.frase}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="comando">…o Jarvis faz</Label>
          <Input
            id="comando"
            name="comando"
            list="exemplos-jarvis"
            defaultValue={atalho?.comando ?? ''}
            placeholder="Ex.: agenda de hoje"
            aria-invalid={e.comando ? true : undefined}
          />
          <datalist id="exemplos-jarvis">
            {EXEMPLOS.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
          {e.comando && <p className="text-status-erro text-sm">{e.comando}</p>}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="equipe"
          defaultChecked={atalho ? atalho.usuario_id === null : false}
          className="size-4"
        />
        Vale para a equipe toda (senão, só para mim)
      </label>
      <div className="flex justify-end gap-2">
        {aoCancelar && (
          <Button type="button" variant="fantasma" onClick={aoCancelar}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={enviando}>
          <GraduationCap aria-hidden /> {enviando ? 'Salvando…' : atalho ? 'Salvar' : 'Ensinar'}
        </Button>
      </div>
    </form>
  )
}

export function TreinarJarvis({
  atalhos,
  naoEntendidas,
}: {
  atalhos: AtalhoLinha[]
  naoEntendidas: NaoEntendida[]
}) {
  const router = useRouter()
  const [editando, setEditando] = useState<AtalhoLinha | null>(null)
  const [frase, setFrase] = useState('')
  const [chave, setChave] = useState(0)
  const recarregar = () => {
    setEditando(null)
    setFrase('')
    setChave((n) => n + 1)
    router.refresh()
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <Card className="space-y-4 p-6" id="ensinar">
          <div>
            <h2 className="text-estrutura font-semibold">
              {editando ? 'Editar atalho' : 'Ensinar um atalho'}
            </h2>
            <p className="text-muted-foreground text-sm">
              Dê um apelido para um comando que o Jarvis já entende. O comando é testado na hora de
              salvar.
            </p>
          </div>
          <Formulario
            key={`${editando?.id ?? 'novo'}-${chave}-${frase}`}
            atalho={editando}
            fraseInicial={frase}
            aoSalvar={recarregar}
            aoCancelar={editando || frase ? () => recarregar() : undefined}
          />
        </Card>

        <section aria-label="Atalhos ensinados" className="space-y-3">
          <h2 className="text-estrutura text-lg font-semibold">Atalhos ensinados</h2>
          {atalhos.length === 0 ? (
            <EstadoVazio
              icone={GraduationCap}
              titulo="Nenhum atalho ainda"
              descricao='Ex.: ensine "bom dia, Jarvis" → "agenda de hoje", ou "cobranças" → "parcelas atrasadas".'
            />
          ) : (
            <Card className="divide-border divide-y p-0">
              {atalhos.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">“{a.frase}”</p>
                    <p className="text-muted-foreground">→ {a.comando}</p>
                  </div>
                  {a.usuario_id === null ? (
                    <Badge tom="destaque">
                      <Users className="size-3" aria-hidden /> Equipe
                    </Badge>
                  ) : (
                    <Badge tom="neutro">Só eu</Badge>
                  )}
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {a.usos} uso(s)
                  </span>
                  <Button
                    size="sm"
                    variant="fantasma"
                    onClick={() => setEditando(a)}
                    aria-label={`Editar ${a.frase}`}
                  >
                    <Pencil aria-hidden />
                  </Button>
                  <ConfirmarAcao
                    titulo="Excluir atalho?"
                    descricao={`O Jarvis deixa de entender “${a.frase}”.`}
                    textoConfirmar="Excluir"
                    gatilho={
                      <Button
                        size="sm"
                        variant="fantasma"
                        className="text-status-erro"
                        aria-label={`Excluir ${a.frase}`}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    }
                    aoConfirmar={async () => {
                      const r = await excluirAtalho(a.id)
                      if (r.erro) toast.error(r.erro)
                      else router.refresh()
                    }}
                  />
                </div>
              ))}
            </Card>
          )}
        </section>
      </div>

      <Card className="h-fit space-y-3 p-5">
        <h2 className="text-estrutura font-semibold">O que ele não entendeu</h2>
        <p className="text-muted-foreground text-xs">
          Só você vê as suas frases. Elas somem sozinhas depois de 60 dias.
        </p>
        {naoEntendidas.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nada por aqui.</p>
        ) : (
          <ul className="space-y-2">
            {naoEntendidas.map((n) => (
              <li
                key={n.id}
                className="border-border flex items-center gap-2 rounded-xl border px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate" title={n.frase}>
                  {n.frase}
                  {n.vezes > 1 && <span className="text-muted-foreground"> ({n.vezes}×)</span>}
                </span>
                <Button
                  size="sm"
                  variant="contorno"
                  onClick={() => {
                    setEditando(null)
                    setFrase(n.frase)
                    document.getElementById('ensinar')?.scrollIntoView({ behavior: 'smooth' })
                  }}
                >
                  Ensinar
                </Button>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={`Descartar ${n.frase}`}
                  onClick={async () => {
                    await descartarNaoEntendida(n.id)
                    router.refresh()
                  }}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
