import { Card } from '@/components/ui/card'
import Image from 'next/image'

/** Moldura das telas abertas (login, senha, offline, instalar): faixa da marca e cartão central. */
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
          <Image
            src="/marca/triade-logo.png"
            alt="Tríade"
            width={160}
            height={206}
            className="mx-auto mb-6 h-auto w-44 rounded-2xl bg-white p-2"
            priority
          />
          <h1 className="text-foreground text-xl font-semibold">{titulo}</h1>
          {descricao && <p className="text-muted-foreground mt-1 text-sm">{descricao}</p>}
          <div className="mt-6">{children}</div>
        </Card>
      </section>
    </main>
  )
}
