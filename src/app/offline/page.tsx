import type { Metadata } from 'next'
import { WifiOff } from 'lucide-react'
import { MolduraAutenticacao } from '@/features/auth/componentes/moldura'
import { BotaoTentarDeNovo } from './tentar-de-novo'

export const metadata: Metadata = { title: 'Sem internet' }

export default function PaginaOffline() {
  return (
    <MolduraAutenticacao titulo="Sem internet">
      <div className="space-y-4 text-sm">
        <div className="text-muted-foreground flex items-center gap-3">
          <WifiOff className="size-6 shrink-0" aria-hidden />
          <p>
            A Bússola precisa de internet para mostrar os dados. Por segurança, nenhuma informação
            de cliente fica guardada no aparelho.
          </p>
        </div>
        <BotaoTentarDeNovo />
      </div>
    </MolduraAutenticacao>
  )
}
