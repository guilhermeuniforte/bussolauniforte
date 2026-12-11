import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { Skeleton } from '@/components/ui/skeleton'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { CascaApp } from '@/features/navegacao/casca-app'
import { COOKIE_MENU } from '@/features/navegacao/menu-lateral'
import { urlAvatar } from '@/lib/storage/servidor'

async function Casca({ children }: { children: React.ReactNode }) {
  const [perfil, cookieStore] = await Promise.all([obterUsuarioAtual(), cookies()])
  const fotoUrl = await urlAvatar(perfil.foto_caminho)
  return (
    <CascaApp
      usuario={{
        id: perfil.id,
        nome: perfil.nome,
        email: perfil.email,
        papel: perfil.papel,
        tema: perfil.tema,
        fotoUrl,
        fotoCaminho: perfil.foto_caminho,
      }}
      menuRecolhido={cookieStore.get(COOKIE_MENU)?.value === 'recolhido'}
    >
      {children}
    </CascaApp>
  )
}

function CarregandoCasca() {
  return (
    <div className="flex min-h-dvh">
      <div className="border-border bg-menu hidden w-20 border-r md:block xl:w-72" />
      <div className="flex-1 space-y-6 p-6">
        <Skeleton className="h-11 max-w-md rounded-full" />
        <Skeleton className="rounded-cartao h-40" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="rounded-cartao h-36" />
          <Skeleton className="rounded-cartao h-36" />
          <Skeleton className="rounded-cartao h-36" />
        </div>
      </div>
    </div>
  )
}

/** Layout das telas logadas: confere a sessão e o perfil e desenha menu e cabeçalho. */
export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<CarregandoCasca />}>
      <Casca>{children}</Casca>
    </Suspense>
  )
}
