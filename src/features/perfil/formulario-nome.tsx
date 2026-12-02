'use client'

import { useActionState, useEffect } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/alert'
import { Campo } from '@/features/auth/componentes/campo'
import { salvarNome } from './acoes'

export function FormularioNome({ nomeAtual }: { nomeAtual: string }) {
  const [estado, acao, enviando] = useActionState(salvarNome, {})

  useEffect(() => {
    if (estado.ok) toast.success('Nome atualizado.')
  }, [estado])

  return (
    <form action={acao} className="flex flex-col gap-4 sm:flex-row sm:items-end" noValidate>
      <div className="flex-1">
        <Campo
          nome="nome"
          rotulo="Nome"
          defaultValue={nomeAtual}
          autoComplete="name"
          required
          erro={estado.campos?.nome}
        />
      </div>
      <Button type="submit" variant="secundario" disabled={enviando}>
        {enviando ? 'Salvando…' : 'Salvar'}
      </Button>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
    </form>
  )
}
