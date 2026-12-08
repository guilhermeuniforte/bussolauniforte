import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Button } from '@/components/ui/button'
import { MolduraAutenticacao } from '@/features/auth/componentes/moldura'
import { confirmarLink } from '@/features/auth/acoes'

export const metadata: Metadata = { title: 'Confirmar acesso', robots: { index: false } }

type Parametros = Promise<{ token_hash?: string; type?: string }>

// Abrir o link não valida nada: só o clique no botão (POST) usa o token de uso único.
async function Formulario({ searchParams }: { searchParams: Parametros }) {
  const { token_hash: tokenHash, type: tipo } = await searchParams
  const valido = !!tokenHash && (tipo === 'invite' || tipo === 'recovery')
  if (!valido) {
    return (
      <p className="text-muted-foreground text-sm">
        Este link está incompleto. Peça ao administrador um novo link.
      </p>
    )
  }
  return (
    <form action={confirmarLink} className="space-y-4">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={tipo} />
      <p className="text-muted-foreground text-sm">
        {tipo === 'invite'
          ? 'Você foi convidado para a Bússola. Clique abaixo para criar a sua senha.'
          : 'Clique abaixo para criar uma nova senha.'}
      </p>
      <Button type="submit" className="w-full">
        {tipo === 'invite' ? 'Criar minha senha' : 'Criar nova senha'}
      </Button>
    </form>
  )
}

export default function PaginaConfirmar({ searchParams }: { searchParams: Parametros }) {
  return (
    <MolduraAutenticacao titulo="Confirmar acesso">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Carregando…</p>}>
        <Formulario searchParams={searchParams} />
      </Suspense>
    </MolduraAutenticacao>
  )
}
