import { Toaster } from '@/components/ui/toaster'
import { SincronizarTema } from '@/features/tema/sincronizar-tema'
import { ehTema } from '@/features/tema/tema'
import { Cabecalho, type UsuarioCabecalho } from './cabecalho'
import { MenuLateral } from './menu-lateral'

/**
 * Casca das telas logadas:
 * - celular (até 767 px): cabeçalho com o botão ☰, que abre o menu na lateral;
 * - tablet (768–1279 px): menu lateral só com ícones;
 * - notebook (≥ 1280 px): menu lateral com nomes, que pode ser recolhido.
 */
export function CascaApp({
  usuario,
  menuRecolhido,
  children,
}: {
  usuario: Omit<UsuarioCabecalho, 'tema'> & { tema: string }
  menuRecolhido: boolean
  children: React.ReactNode
}) {
  const tema = ehTema(usuario.tema) ? usuario.tema : 'automatico'
  return (
    <div className="flex min-h-dvh">
      <a
        href="#conteudo"
        className="bg-background sr-only z-50 rounded-full px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <MenuLateral recolhidoInicial={menuRecolhido} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Cabecalho usuario={{ ...usuario, tema }} />
        <main
          id="conteudo"
          className="flex-1 px-4 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] md:px-6 lg:px-8"
        >
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
      <Toaster />
      <SincronizarTema tema={tema} />
    </div>
  )
}
