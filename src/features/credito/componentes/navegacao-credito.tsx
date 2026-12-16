'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

// Produtos Financeiros (Módulo 42): só consórcios. Instituições e produtos ficam em Cadastros.
const ABAS = [
  { href: '/credito/consorcios', rotulo: 'Painel', exata: true },
  { href: '/credito/consorcios/cotas', rotulo: 'Cotas' },
  { href: '/credito/comissoes', rotulo: 'Comissões' },
]

export function NavegacaoCredito() {
  const caminho = usePathname()
  return (
    <nav aria-label="Consórcios" className="-mx-1 overflow-x-auto pb-1">
      <ul className="flex w-max gap-2 px-1">
        {ABAS.map((a) => {
          const ativa = a.exata
            ? caminho === a.href
            : caminho === a.href || caminho.startsWith(`${a.href}/`)
          return (
            <li key={a.href}>
              <Link
                href={a.href}
                aria-current={ativa ? 'page' : undefined}
                className={cn(
                  'focus-visible:ring-azul-violeta inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                  ativa
                    ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                    : 'border-border bg-card text-foreground hover:bg-muted',
                )}
              >
                {a.rotulo}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
