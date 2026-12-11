'use client'

import Link from 'next/link'
import { Sino } from '@/features/notificacoes/componentes/sino'
import { Marca } from '@/components/marca'
import { BotaoBusca } from '@/features/busca/busca-global'
import { BotaoJarvis } from '@/features/jarvis/componentes/botao-jarvis'
import { PainelPerfil, type UsuarioPerfil } from '@/features/perfil/componentes/painel-perfil'
import { MenuCelular } from './menu-celular'

export type UsuarioCabecalho = UsuarioPerfil

const botaoRedondo =
  'relative flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-azul-violeta focus-visible:outline-none'

/** Cabeçalho das telas logadas: busca global, notificações e menu do usuário. */
export function Cabecalho({ usuario }: { usuario: UsuarioCabecalho }) {
  return (
    <header className="border-border bg-background/90 sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 md:px-6 lg:px-8">
        <MenuCelular classeBotao={botaoRedondo} />
        <Link href="/" aria-label="Início" className="md:hidden">
          <Marca tamanho={36} comNome={false} />
        </Link>
        <div className="flex flex-1 justify-start">
          <BotaoBusca />
        </div>
        <BotaoJarvis classeBotao={botaoRedondo} />
        <Sino classeBotao={botaoRedondo} />
        <PainelPerfil usuario={usuario} />
      </div>
    </header>
  )
}
