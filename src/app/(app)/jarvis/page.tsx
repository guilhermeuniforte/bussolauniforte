import type { Metadata } from 'next'
import Link from 'next/link'
import { GraduationCap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { PainelJarvis } from '@/features/jarvis/componentes/painel-jarvis'
import { EXEMPLOS } from '@/features/jarvis/interpretar'

export const metadata: Metadata = { title: 'Jarvis' }

export default function PaginaJarvis() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Jarvis"
        descricao="Peça em português: consultas, tarefas, agenda e atalhos para as telas. Também abre com Ctrl+J em qualquer tela."
        acoes={
          <Button asChild variant="contorno">
            <Link href="/jarvis/treinar">
              <GraduationCap aria-hidden /> Treinar o Jarvis
            </Link>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card className="flex h-[min(75dvh,42rem)] flex-col p-4">
          <PainelJarvis />
        </Card>
        <Card className="h-fit space-y-2 p-5 text-sm">
          <h2 className="text-estrutura font-semibold">O que ele entende</h2>
          <ul className="text-muted-foreground list-disc space-y-1 pl-4">
            {EXEMPLOS.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          <p className="text-muted-foreground pt-2 text-xs">
            Antes de criar uma tarefa ou marcar um compromisso, o Jarvis mostra o que entendeu para
            você conferir. Ele só vê o que você já vê no sistema.
          </p>
        </Card>
      </div>
    </div>
  )
}
