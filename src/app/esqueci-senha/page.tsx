import Link from 'next/link'
import type { Metadata } from 'next'
import { Button } from '@/components/ui/button'
import { MolduraAutenticacao } from '@/features/auth/componentes/moldura'

export const metadata: Metadata = { title: 'Esqueci minha senha' }

export default function PaginaEsqueciSenha() {
  return (
    <MolduraAutenticacao titulo="Esqueci minha senha">
      <div className="text-foreground space-y-4 text-sm">
        <p>
          Por segurança, a troca de senha é feita por um link que o <strong>administrador</strong>{' '}
          gera no sistema.
        </p>
        <ol className="text-muted-foreground list-decimal space-y-1 pl-5">
          <li>Peça ao Guilherme um link de redefinição de senha.</li>
          <li>Abra o link no aparelho em que você usa a Bússola.</li>
          <li>Crie a nova senha e pronto.</li>
        </ol>
        <p className="text-muted-foreground">
          O link vale por tempo limitado e só pode ser usado uma vez.
        </p>
        <Button asChild variant="contorno" className="w-full">
          <Link href="/entrar">Voltar para o login</Link>
        </Button>
      </div>
    </MolduraAutenticacao>
  )
}
