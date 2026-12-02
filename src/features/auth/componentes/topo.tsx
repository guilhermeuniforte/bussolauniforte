import Link from 'next/link'
import { Compass, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Perfil } from '@/lib/supabase/database.types'
import { sair } from '../acoes'

/** Cabeçalho provisório das páginas logadas (o layout completo chega no Módulo 2). */
export function Topo({ perfil }: { perfil: Perfil }) {
  return (
    <header className="border-border bg-background border-b">
      <div className="from-marinho to-laranja h-1.5 bg-linear-to-r" aria-hidden />
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="text-estrutura flex items-center gap-2 font-semibold">
          <Compass className="size-6" aria-hidden />
          Bússola
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground hidden text-sm sm:inline">{perfil.nome}</span>
          <form action={sair}>
            <Button type="submit" variant="contorno" size="sm">
              <LogOut aria-hidden />
              Sair
            </Button>
          </form>
        </div>
      </div>
    </header>
  )
}
