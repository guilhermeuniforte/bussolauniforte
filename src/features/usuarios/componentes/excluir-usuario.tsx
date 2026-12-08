'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { consultarVinculos, excluirUsuario, type Vinculos } from '../acoes'

const ROTULOS: [keyof Vinculos, string, string][] = [
  ['clientes', 'cliente na carteira', 'clientes na carteira'],
  ['apolices', 'apólice', 'apólices'],
  ['comissoes', 'comissão', 'comissões'],
  ['consorcios', 'consórcio/crédito', 'consórcios/créditos'],
  ['oportunidades', 'oportunidade', 'oportunidades'],
  ['tarefas', 'tarefa', 'tarefas'],
  ['sinistros', 'sinistro', 'sinistros'],
]

export type OpcaoUsuario = { id: string; nome: string }

/** Excluir usuário: direto sem histórico; com histórico, escolhe para quem vai tudo. */
export function ExcluirUsuario({
  id,
  nome,
  email,
  destinos,
}: {
  id: string
  nome: string
  email: string
  destinos: OpcaoUsuario[]
}) {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [vinculos, setVinculos] = useState<Vinculos | null>(null)
  const [destino, setDestino] = useState('')
  const [erro, setErro] = useState<string>()
  const [pendente, iniciar] = useTransition()

  const itens = vinculos ? ROTULOS.filter(([k]) => vinculos[k] > 0) : []
  const temHistorico = itens.length > 0
  const nomeDestino = destinos.find((d) => d.id === destino)?.nome

  function abrir() {
    setErro(undefined)
    setDestino('')
    setVinculos(null)
    setAberto(true)
    iniciar(async () => {
      const r = await consultarVinculos(id)
      if (r.erro) setErro(r.erro)
      else setVinculos(r.vinculos ?? null)
    })
  }

  function confirmar() {
    setErro(undefined)
    iniciar(async () => {
      const r = await excluirUsuario(id, temHistorico ? destino : null)
      if (r.erro) {
        setErro(r.erro)
        return
      }
      setAberto(false)
      toast.success(
        r.transferidoPara
          ? `${nome} foi excluído. O histórico foi para ${r.transferidoPara}.`
          : `${nome} foi excluído.`,
      )
      router.refresh()
    })
  }

  return (
    <>
      <Button type="button" size="sm" variant="contorno" onClick={abrir}>
        <Trash2 aria-hidden /> Excluir
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogTitle>Excluir {nome}?</DialogTitle>
          <DialogDescription>
            {email}. O acesso, o perfil, a conexão com o Outlook, os compromissos particulares, as
            notificações e as metas pessoais são apagados. <strong>Não tem volta.</strong> Para só
            tirar o acesso, use Desativar.
          </DialogDescription>

          {!vinculos && !erro && (
            <p className="text-muted-foreground text-sm">Conferindo o histórico…</p>
          )}

          {vinculos && !temHistorico && (
            <p className="text-sm">
              Este usuário não tem histórico no sistema: a exclusão é direta.
            </p>
          )}

          {temHistorico && (
            <div className="space-y-3">
              <div className="text-sm">
                <p className="font-medium">Ligado a {nome.split(' ')[0]}:</p>
                <ul className="text-muted-foreground mt-1 list-disc pl-5">
                  {itens.map(([k, um, varios]) => (
                    <li key={k}>
                      {vinculos![k]} {vinculos![k] === 1 ? um : varios}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`destino-${id}`}>Transferir tudo para</Label>
                <Select
                  id={`destino-${id}`}
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                >
                  <option value="">Escolha um usuário…</option>
                  {destinos.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nome}
                    </option>
                  ))}
                </Select>
                <p className="text-muted-foreground text-xs">
                  Apólices, comissões (inclusive as já recebidas), consórcios, oportunidades,
                  tarefas, sinistros, a carteira de clientes e os compromissos futuros com cliente
                  passam a ser dele. Onde ele já participa, os percentuais são somados.
                </p>
              </div>
            </div>
          )}

          {erro && <Alert tom="erro">{erro}</Alert>}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="fantasma"
              onClick={() => setAberto(false)}
              disabled={pendente}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="perigo"
              onClick={confirmar}
              disabled={pendente || !vinculos || (temHistorico && !destino)}
            >
              {temHistorico && nomeDestino
                ? `Transferir para ${nomeDestino.split(' ')[0]} e excluir`
                : 'Excluir usuário'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
