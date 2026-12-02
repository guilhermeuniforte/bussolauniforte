'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/alert'
import { definirSenha } from '../acoes'
import { SENHA_MINIMA } from '../esquemas'
import { Campo } from './campo'

export function FormularioSenha({ email }: { email: string }) {
  const [estado, acao, enviando] = useActionState(definirSenha, {})

  return (
    <form action={acao} className="space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      {/* Ajuda o gerenciador de senhas a guardar a senha no usuário certo. */}
      <input type="email" name="usuario" value={email} autoComplete="username" readOnly hidden />
      <Campo
        nome="senha"
        rotulo="Nova senha"
        type="password"
        autoComplete="new-password"
        minLength={SENHA_MINIMA}
        required
        erro={estado.campos?.senha}
      />
      <Campo
        nome="confirmacao"
        rotulo="Repita a nova senha"
        type="password"
        autoComplete="new-password"
        required
        erro={estado.campos?.confirmacao}
      />
      <p className="text-muted-foreground text-xs">
        Pelo menos {SENHA_MINIMA} caracteres, com letras e números.
      </p>
      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando ? 'Salvando…' : 'Salvar senha e entrar'}
      </Button>
    </form>
  )
}
