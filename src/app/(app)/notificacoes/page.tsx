import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { listarNotificacoes } from '@/features/notificacoes/acoes'
import { CentralNotificacoes } from '@/features/notificacoes/componentes/central'

export const metadata: Metadata = { title: 'Notificações' }

async function Conteudo() {
  const { itens } = await listarNotificacoes(100)
  return <CentralNotificacoes itens={itens} />
}

export default function PaginaNotificacoes() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Notificações"
        descricao="Seus avisos dos últimos meses (os lidos somem depois de 90 dias)."
        acoes={
          <Button asChild variant="contorno">
            <Link href="/notificacoes/preferencias">
              <Settings2 aria-hidden /> Minhas notificações
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
