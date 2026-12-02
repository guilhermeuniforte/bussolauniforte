import { Suspense } from 'react'
import type { Metadata } from 'next'
import { MolduraAutenticacao } from '@/features/auth/componentes/moldura'
import { FormularioSenha } from '@/features/auth/componentes/formulario-senha'
import { obterUsuarioAtual } from '@/features/auth/sessao'

export const metadata: Metadata = { title: 'Definir senha' }

async function Conteudo() {
  const perfil = await obterUsuarioAtual()
  return (
    <>
      <p className="text-muted-foreground mb-4 text-sm">
        Olá, <strong className="text-foreground">{perfil.nome}</strong>. Crie a senha que você vai
        usar para entrar com <strong className="text-foreground">{perfil.email}</strong>.
      </p>
      <FormularioSenha email={perfil.email} />
    </>
  )
}

export default function PaginaDefinirSenha() {
  return (
    <MolduraAutenticacao titulo="Definir senha">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Carregando…</p>}>
        <Conteudo />
      </Suspense>
    </MolduraAutenticacao>
  )
}
