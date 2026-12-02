'use client'

import { useActionState } from 'react'
import { UserPlus } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/features/auth/componentes/campo'
import { convidarUsuario } from '../acoes'
import { CaixaLink } from './caixa-link'

export function FormularioConvite() {
  const [estado, acao, enviando] = useActionState(convidarUsuario, {})

  return (
    <div className="space-y-4">
      <form
        action={acao}
        className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
        noValidate
      >
        <Campo nome="nome" rotulo="Nome" autoComplete="off" required erro={estado.campos?.nome} />
        <Campo
          nome="email"
          rotulo="E-mail"
          type="email"
          autoComplete="off"
          required
          erro={estado.campos?.email}
        />
        <Button type="submit" disabled={enviando}>
          <UserPlus aria-hidden />
          {enviando ? 'Gerando…' : 'Gerar convite'}
        </Button>
      </form>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      {estado.link && <CaixaLink link={estado.link} para={estado.para} tipo="convite" />}
    </div>
  )
}
