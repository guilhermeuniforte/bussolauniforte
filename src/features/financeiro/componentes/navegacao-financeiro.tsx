'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

const ABAS = [
  { href: '/financeiro', rotulo: 'Visão geral', exata: true },
  { href: '/financeiro/parcelas', rotulo: 'Parcelas' },
  { href: '/financeiro/inadimplentes', rotulo: 'Inadimplentes' },
  { href: '/financeiro/comissoes', rotulo: 'Comissões' },
  { href: '/financeiro/conferencia', rotulo: 'Conferência' },
  { href: '/financeiro/extrato', rotulo: 'Extrato por corretor' },
]

export function NavegacaoFinanceiro() {
  const caminho = usePathname()
  return (
    <nav aria-label="Financeiro" className="-mx-1 overflow-x-auto pb-1">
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
