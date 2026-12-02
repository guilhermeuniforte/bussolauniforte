import { Suspense } from 'react'
import Link from 'next/link'
import { Users } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'
import { Topo } from '@/features/auth/componentes/topo'
import { obterUsuarioAtual } from '@/features/auth/sessao'

type Parametros = Promise<{ aviso?: string }>

async function Inicio({ searchParams }: { searchParams: Parametros }) {
  const [perfil, { aviso }] = await Promise.all([obterUsuarioAtual(), searchParams])
  const primeiroNome = perfil.nome.split(' ')[0]

  return (
    <>
      <Topo perfil={perfil} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {aviso === 'sem-permissao' && <Alert tom="erro">Essa área é só do administrador.</Alert>}
        <div>
          <h1 className="text-estrutura text-2xl font-semibold">Olá, {primeiroNome}!</h1>
          <p className="text-muted-foreground mt-1">
            A Bússola está sendo construída módulo a módulo. As telas de trabalho chegam nos
            próximos módulos.
          </p>
        </div>

        {perfil.papel === 'admin' && (
          <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="size-5" aria-hidden /> Usuários
              </CardTitle>
              <CardDescription className="mt-1">
                Convide, desative e gere links de redefinição de senha.
              </CardDescription>
            </div>
            <Button asChild variant="secundario">
              <Link href="/admin/usuarios">Abrir</Link>
            </Button>
          </Card>
        )}
      </main>
    </>
  )
}

export default function PaginaInicial({ searchParams }: { searchParams: Parametros }) {
  return (
    <Suspense fallback={<p className="text-muted-foreground p-8">Carregando…</p>}>
      <Inicio searchParams={searchParams} />
    </Suspense>
  )
}
