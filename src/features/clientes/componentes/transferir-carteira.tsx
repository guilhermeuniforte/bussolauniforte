'use client'

import { useState, useTransition } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { transferirCarteira } from '../acoes'

/** Transferência de carteira (só admin): todos os clientes de um corretor passam para outro. */
export function TransferirCarteira({ corretores }: { corretores: { id: string; nome: string }[] }) {
  const [aberto, setAberto] = useState(false)
  const [de, setDe] = useState('')
  const [para, setPara] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()

  function confirmar() {
    setErro(null)
    iniciar(async () => {
      const r = await transferirCarteira(para, de, null)
      if ('erro' in r && r.erro) return setErro(r.erro)
      toast.success(`${r.quantidade ?? 0} cliente(s) transferido(s).`)
      setAberto(false)
    })
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="contorno">
          <ArrowRightLeft aria-hidden /> Transferir carteira
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>Transferir carteira</DialogTitle>
        <DialogDescription className="mt-1">
          Todos os clientes de um corretor passam para outro. Fica registrado na auditoria.
        </DialogDescription>
        <div className="mt-5 space-y-4">
          {erro && <Alert tom="erro">{erro}</Alert>}
          <CampoSelecao nome="de" rotulo="De" value={de} onChange={(e) => setDe(e.target.value)}>
            <option value="">Escolha…</option>
            {corretores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="para"
            rotulo="Para"
            value={para}
            onChange={(e) => setPara(e.target.value)}
          >
            <option value="">Escolha…</option>
            {corretores
              .filter((c) => c.id !== de)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
          </CampoSelecao>
          <div className="flex justify-end">
            <Button onClick={confirmar} disabled={!de || !para || pendente}>
              {pendente ? 'Transferindo…' : 'Transferir'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
