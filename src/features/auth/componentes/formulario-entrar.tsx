'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/alert'
import { entrar } from '../acoes'
import { Campo } from './campo'

export function FormularioEntrar({ children }: { children?: React.ReactNode }) {
  const [estado, acao, enviando] = useActionState(entrar, {})

  return (
    <form action={acao} className="space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      <Campo
        nome="email"
        rotulo="E-mail"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        erro={estado.campos?.email}
      />
      <Campo
        nome="senha"
        rotulo="Senha"
        type="password"
        autoComplete="current-password"
        required
        erro={estado.campos?.senha}
      />
      {children}
      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </Button>
      <p className="text-center text-sm">
        <Link
          href="/esqueci-senha"
          className="text-azul-violeta underline-offset-4 hover:underline"
        >
          Esqueci minha senha
        </Link>
      </p>
    </form>
  )
}
