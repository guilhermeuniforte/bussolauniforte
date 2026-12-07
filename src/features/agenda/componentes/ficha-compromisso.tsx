'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { cancelarCompromisso, excluirCompromisso, salvarPautaAta } from '../acoes'

export function AcoesCompromisso({
  id,
  cancelado,
  podeExcluir,
}: {
  id: string
  cancelado: boolean
  podeExcluir: boolean
}) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="contorno"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await cancelarCompromisso(id, !cancelado)
            if (r.erro) toast.error(r.erro)
            else {
              toast.success(cancelado ? 'Compromisso reativado.' : 'Compromisso cancelado.')
              router.refresh()
            }
          })
        }
      >
        {cancelado ? <RotateCcw aria-hidden /> : <Ban aria-hidden />}{' '}
        {cancelado ? 'Reativar' : 'Cancelar'}
      </Button>
      {podeExcluir && (
        <ConfirmarAcao
          titulo="Excluir compromisso?"
          descricao="Ele some da agenda de todos. Para manter o registro, prefira cancelar."
          textoConfirmar="Excluir compromisso"
          gatilho={
            <Button variant="fantasma" className="text-status-erro">
              <Trash2 aria-hidden /> Excluir
            </Button>
          }
          aoConfirmar={async () => {
            const r = await excluirCompromisso(id)
            if (r?.erro) toast.error(r.erro)
          }}
        />
      )}
    </div>
  )
}

/** Pauta (antes) e ata (depois) da reunião. */
export function PautaAta({
  id,
  pauta,
  ata,
}: {
  id: string
  pauta: string | null
  ata: string | null
}) {
  const [p, setP] = useState(pauta ?? '')
  const [a, setA] = useState(ata ?? '')
  const [pendente, iniciar] = useTransition()
  const mudou = p !== (pauta ?? '') || a !== (ata ?? '')
  return (
    <Card className="space-y-4 p-5">
      <div className="space-y-1.5">
        <Label htmlFor="pauta">Pauta</Label>
        <Textarea
          id="pauta"
          rows={4}
          value={p}
          onChange={(e) => setP(e.target.value)}
          placeholder="Assuntos para tratar"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ata">Ata / anotações</Label>
        <Textarea
          id="ata"
          rows={8}
          value={a}
          onChange={(e) => setA(e.target.value)}
          placeholder="O que foi decidido. Os encaminhamentos viram tarefas abaixo."
        />
      </div>
      <div className="flex justify-end">
        <Button
          disabled={!mudou || pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await salvarPautaAta(id, p, a)
              if (r.erro) toast.error(r.erro)
              else toast.success('Pauta e ata salvas.')
            })
          }
        >
          {pendente ? 'Salvando…' : 'Salvar pauta e ata'}
        </Button>
      </div>
    </Card>
  )
}
