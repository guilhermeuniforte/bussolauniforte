import { Compass } from 'lucide-react'

export default function PaginaInicial() {
  return (
    <main className="flex min-h-dvh flex-col">
      <div className="from-marinho to-laranja h-2 bg-linear-to-r" aria-hidden />
      <section className="flex flex-1 items-center justify-center p-6">
        <div className="rounded-cartao border-border bg-card w-full max-w-md border p-8 text-center shadow-sm">
          <div className="bg-marinho mx-auto mb-6 flex size-16 items-center justify-center rounded-full text-white">
            <Compass className="size-8" aria-hidden />
          </div>
          <h1 className="text-estrutura text-3xl font-semibold">Bússola</h1>
          <p className="text-muted-foreground mt-2">Em construção</p>
          <p className="text-muted-foreground mt-6 text-sm">
            O sistema de gestão da corretora está sendo preparado, módulo a módulo.
          </p>
        </div>
      </section>
    </main>
  )
}
