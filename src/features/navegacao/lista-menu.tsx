'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { ITEM_CONFIGURACOES, itemAtivo, SECOES_MENU, type ItemMenu } from './itens'

/** Um item do menu: link (disponível) ou item desabilitado com "em breve". */
export function ItemDoMenu({
  item,
  compacto = false,
  aoNavegar,
}: {
  item: ItemMenu
  compacto?: boolean
  aoNavegar?: () => void
}) {
  const caminho = usePathname()
  const ativo = itemAtivo(item.href, caminho)
  const Icone = item.icone
  const base = cn(
    'group flex min-h-11 items-center gap-3 rounded-full text-sm font-medium transition-colors',
    compacto ? 'justify-center px-0' : 'px-4',
  )

  if (item.emBreveModulo) {
    return (
      <span
        aria-disabled="true"
        title={`${item.rotulo}: em breve (Módulo ${item.emBreveModulo})`}
        className={cn(base, 'text-muted-foreground/70 cursor-not-allowed')}
      >
        <Icone className="size-5 shrink-0" aria-hidden />
        {compacto ? (
          <span className="sr-only">{item.rotulo} (em breve)</span>
        ) : (
          <>
            <span className="flex-1 truncate">{item.rotulo}</span>
            <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
              em breve
            </span>
          </>
        )}
      </span>
    )
  }

  return (
    <Link
      href={item.href}
      onClick={aoNavegar}
      aria-current={ativo ? 'page' : undefined}
      title={compacto ? item.rotulo : undefined}
      className={cn(
        base,
        'focus-visible:ring-azul-violeta focus-visible:ring-2 focus-visible:outline-none',
        ativo ? 'bg-menu-ativo text-menu-ativo-texto shadow-sm' : 'text-foreground hover:bg-muted',
      )}
    >
      <Icone className="size-5 shrink-0" aria-hidden />
      {compacto ? (
        <span className="sr-only">{item.rotulo}</span>
      ) : (
        <span className="truncate">{item.rotulo}</span>
      )}
    </Link>
  )
}

/** Todas as seções do menu (usado no menu lateral e na gaveta "Mais" do celular). */
export function ListaMenu({
  compacto = false,
  aoNavegar,
}: {
  compacto?: boolean
  aoNavegar?: () => void
}) {
  return (
    <nav aria-label="Menu principal" className="flex flex-1 flex-col gap-4">
      {SECOES_MENU.map((secao) => (
        <div key={secao.titulo}>
          {compacto ? (
            <div className="bg-border mx-auto mb-2 h-px w-8 first:hidden" aria-hidden />
          ) : (
            <p className="text-muted-foreground mb-1.5 px-4 text-[11px] font-semibold tracking-wider uppercase">
              {secao.titulo}
            </p>
          )}
          <ul className="space-y-0.5">
            {secao.itens.map((item) => (
              <li key={item.href}>
                <ItemDoMenu item={item} compacto={compacto} aoNavegar={aoNavegar} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="mt-auto">
        <ItemDoMenu item={ITEM_CONFIGURACOES} compacto={compacto} aoNavegar={aoNavegar} />
      </div>
    </nav>
  )
}
