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
import { salvarCadastro, type EstadoCadastro } from '../acoes'
import type { EntidadeCadastro } from '../esquemas'

/** Formulário de cadastro numa janela: cria ou edita e fecha ao salvar. */
function Formulario({
  entidade,
  id,
  aoSalvar,
  children,
}: {
  entidade: EntidadeCadastro
  id: string | null
  aoSalvar: () => void
  children: (estado: EstadoCadastro) => React.ReactNode
}) {
  const [estado, acao, enviando] = useActionState(salvarCadastro.bind(null, entidade, id), {})

  useEffect(() => {
    if (estado.ok) {
      toast.success(id ? 'Alterações salvas.' : 'Cadastro criado.')
      aoSalvar()
    }
  }, [estado, id, aoSalvar])

  return (
    <form action={acao} className="mt-5 space-y-4" noValidate>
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

export function DialogoCadastro({
  entidade,
  id = null,
  titulo,
  descricao,
  gatilho,
  children,
}: {
  entidade: EntidadeCadastro
  id?: string | null
  titulo: string
  descricao?: string
  gatilho: React.ReactNode
  children: (estado: EstadoCadastro) => React.ReactNode
}) {
  const [aberto, setAberto] = useState(false)
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{gatilho}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>{titulo}</DialogTitle>
        {descricao && <DialogDescription className="mt-1">{descricao}</DialogDescription>}
        {/* key: cada abertura começa um formulário limpo */}
        {aberto && (
          <Formulario entidade={entidade} id={id} aoSalvar={() => setAberto(false)}>
            {children}
          </Formulario>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Caixa "Ativo/Ativa" padrão dos cadastros. */
export function CampoAtivo({
  nome = 'ativo',
  rotulo = 'Ativo',
  marcado = true,
}: {
  nome?: string
  rotulo?: string
  marcado?: boolean
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        name={nome}
        defaultChecked={marcado}
        className="size-5 accent-[var(--menu-ativo)]"
      />
      {rotulo}
    </label>
  )
}

/** Campo de seleção com rótulo e erro, no padrão dos formulários. */
export function CampoSelecao({
  nome,
  rotulo,
  erro,
  children,
  ...props
}: React.ComponentProps<'select'> & { nome: string; rotulo: string; erro?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={nome} className="text-foreground text-sm font-medium">
        {rotulo}
      </label>
      <div className="relative">
        <select
          id={nome}
          name={nome}
          aria-invalid={erro ? true : undefined}
          className="rounded-campo border-border bg-background text-foreground focus-visible:ring-azul-violeta aria-invalid:border-status-erro flex min-h-11 w-full appearance-none border px-4 py-2 text-base focus-visible:ring-2 focus-visible:outline-none md:text-sm"
          {...props}
        >
          {children}
        </select>
      </div>
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </div>
  )
}
