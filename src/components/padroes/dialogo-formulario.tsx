'use client'

import { useActionState, useEffect, useState } from 'react'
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

export type EstadoDialogo = { ok?: boolean; erro?: string; campos?: Record<string, string> }

function Formulario({
  acao,
  mensagemOk,
  aoSalvar,
  children,
}: {
  acao: (estado: EstadoDialogo, formData: FormData) => Promise<EstadoDialogo>
  mensagemOk: string
  aoSalvar: () => void
  children: (estado: EstadoDialogo) => React.ReactNode
}) {
  const [estado, enviar, enviando] = useActionState(acao, {})
  useEffect(() => {
    if (estado.ok) {
      toast.success(mensagemOk)
      aoSalvar()
    }
  }, [estado, mensagemOk, aoSalvar])
  return (
    <form action={enviar} className="mt-5 space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      {children(estado)}
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </form>
  )
}

/** Formulário numa janela, ligado a uma Server Action; fecha e avisa ao salvar. */
export function DialogoFormulario({
  acao,
  titulo,
  descricao,
  gatilho,
  mensagemOk = 'Salvo.',
  children,
}: {
  acao: (estado: EstadoDialogo, formData: FormData) => Promise<EstadoDialogo>
  titulo: string
  descricao?: string
  gatilho: React.ReactNode
  mensagemOk?: string
  children: (estado: EstadoDialogo) => React.ReactNode
}) {
  const [aberto, setAberto] = useState(false)
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{gatilho}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>{titulo}</DialogTitle>
        {descricao && <DialogDescription className="mt-1">{descricao}</DialogDescription>}
        {aberto && (
          <Formulario acao={acao} mensagemOk={mensagemOk} aoSalvar={() => setAberto(false)}>
            {children}
          </Formulario>
        )}
      </DialogContent>
    </Dialog>
  )
}
