'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { StatusCaso } from '../tipos'

export type LinhaCaso = {
  id: string
  cliente: string
  semCliente: boolean
  descricao: string
  detalhe: string | null
  solicitante: string | null
  quando: string
  status: StatusCaso
  /** Texto para a busca (cliente, descrição, apólice). */
  busca: string
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Lista do Em andamento (Módulo 29C): cliente e descrição, quem pediu e o status. Clicar no
 * status (ou na linha) abre a janela com o histórico e as ações do caso.
 */
export function TabelaCasos({
  linhas,
  janelas,
}: {
  linhas: LinhaCaso[]
  /** Conteúdo da janela de cada caso (histórico e ações), montado no servidor. */
  janelas: Record<string, React.ReactNode>
}) {
  const [busca, setBusca] = useState('')
  const termo = semAcento(busca.trim())
  const visiveis = termo ? linhas.filter((l) => semAcento(l.busca).includes(termo)) : linhas
  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar cliente, apólice ou assunto"
          aria-label="Buscar nos casos"
          className="pl-10"
        />
      </div>
      <div className="rounded-cartao border-border bg-card overflow-hidden border">
        <div className="text-muted-foreground border-border hidden grid-cols-[1fr_10rem_10rem] gap-4 border-b px-4 py-3 text-sm md:grid">
          <span>Cliente e descrição</span>
          <span>Solicitado por</span>
          <span>Status</span>
        </div>
        {visiveis.length === 0 ? (
          <p className="text-muted-foreground px-4 py-6 text-sm">Nenhum caso com “{busca}”.</p>
        ) : (
          <ul className="divide-border divide-y">
            {visiveis.map((l) => (
              <li key={l.id}>
                <Dialog>
                  <DialogTrigger className="hover:bg-muted focus-visible:bg-muted grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors focus-visible:outline-none md:grid-cols-[1fr_10rem_10rem]">
                    <span className="min-w-0">
                      <span
                        className={
                          l.semCliente
                            ? 'text-status-atencao block truncate font-semibold'
                            : 'text-foreground block truncate font-semibold'
                        }
                      >
                        {l.cliente}
                      </span>
                      <span className="text-muted-foreground block truncate text-sm">
                        {l.descricao}
                      </span>
                      {l.detalhe && (
                        <span className="text-muted-foreground block truncate text-xs">
                          Último: {l.detalhe} · {l.quando}
                        </span>
                      )}
                    </span>
                    <span className="text-muted-foreground hidden text-sm md:block">
                      {l.solicitante ?? '—'}
                    </span>
                    <span className="justify-self-end md:justify-self-start">
                      <Badge tom={l.status.tom}>{l.status.rotulo}</Badge>
                      <span className="text-muted-foreground mt-1 block text-right text-xs md:hidden">
                        {l.solicitante ?? ''}
                      </span>
                    </span>
                  </DialogTrigger>
                  <DialogContent className="max-h-[85dvh] space-y-4 overflow-y-auto p-6 sm:max-w-2xl">
                    <div className="space-y-1 pr-8">
                      <DialogTitle>{l.cliente}</DialogTitle>
                      <DialogDescription>
                        {l.descricao}
                        {l.solicitante ? ` · ${l.solicitante}` : ''}
                      </DialogDescription>
                      <Badge tom={l.status.tom}>{l.status.rotulo}</Badge>
                    </div>
                    {janelas[l.id]}
                  </DialogContent>
                </Dialog>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        Status pelos e-mails: “Aguard. retorno” quando o último e-mail foi da equipe; “Em andamento”
        quando o cliente ou a seguradora respondeu, ou houve anotação.
      </p>
    </div>
  )
}
