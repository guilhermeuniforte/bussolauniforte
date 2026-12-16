'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

export const ABAS_CADASTROS = [
  { href: '/cadastros/seguradoras', rotulo: 'Seguradoras' },
  { href: '/cadastros/ramos', rotulo: 'Ramos' },
  { href: '/cadastros/produtos', rotulo: 'Produtos' },
  { href: '/cadastros/parceiros', rotulo: 'Parceiros' },
  { href: '/cadastros/corretores', rotulo: 'Corretores' },
  { href: '/cadastros/comissoes', rotulo: 'Comissões' },
  { href: '/cadastros/instituicoes-produtos', rotulo: 'Consórcios: instituições e produtos' },
  { href: '/cadastros/tipos-documento', rotulo: 'Tipos de documento' },
  { href: '/cadastros/leitura-emails', rotulo: 'Leitura de e-mails' },
]

/** Abas em pílula dos cadastros (rolam na horizontal no celular). */
export function NavegacaoCadastros() {
  const caminho = usePathname()
  return (
    <nav aria-label="Cadastros" className="-mx-1 overflow-x-auto pb-1">
      <ul className="flex w-max gap-2 px-1">
        {ABAS_CADASTROS.map((a) => {
          const ativa = caminho === a.href || caminho.startsWith(`${a.href}/`)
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
