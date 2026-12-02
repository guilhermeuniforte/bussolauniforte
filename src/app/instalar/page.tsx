import Link from 'next/link'
import type { Metadata } from 'next'
import { Button } from '@/components/ui/button'
import { MolduraAutenticacao } from '@/features/auth/componentes/moldura'
import { InstrucoesInstalar } from '@/features/pwa/instrucoes-instalar'

export const metadata: Metadata = { title: 'Instalar o app' }

export default function PaginaInstalar() {
  return (
    <MolduraAutenticacao
      titulo="Instalar a Bússola"
      descricao="Use como um aplicativo, em tela cheia, sem passar pela loja."
    >
      <InstrucoesInstalar />
      <Button asChild variant="contorno" className="mt-6 w-full">
        <Link href="/">Voltar</Link>
      </Button>
    </MolduraAutenticacao>
  )
}
