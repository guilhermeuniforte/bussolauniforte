import { Compass } from 'lucide-react'
import { Card } from '@/components/ui/card'

/** Moldura das telas de login: faixa da marca no topo e cartão central. */
export function MolduraAutenticacao({
  titulo,
  descricao,
  children,
}: {
  titulo: string
  descricao?: string
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col">
      <div className="from-marinho to-laranja h-2 bg-linear-to-r" aria-hidden />
      <section className="flex flex-1 items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="bg-marinho flex size-11 items-center justify-center rounded-full text-white">
              <Compass className="size-6" aria-hidden />
            </div>
            <span className="text-estrutura text-2xl font-semibold">Bússola</span>
          </div>
          <h1 className="text-foreground text-xl font-semibold">{titulo}</h1>
          {descricao && <p className="text-muted-foreground mt-1 text-sm">{descricao}</p>}
          <div className="mt-6">{children}</div>
        </Card>
      </section>
    </main>
  )
}
