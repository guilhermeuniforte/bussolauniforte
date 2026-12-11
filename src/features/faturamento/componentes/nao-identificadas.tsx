'use client'

import { useTransition } from 'react'
import { ExternalLink, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatarDataHora } from '@/lib/formatadores'
import { dispensarEmailFatura } from '../acoes'

export type EmailNaoIdentificado = {
  id: string
  assunto: string
  remetente: string
  remetente_nome: string | null
  enviado_em: string
  email_link: string | null
  email_caixas: string | null
  situacao: string
  ultimo_erro: string | null
}

function Dispensar({ id }: { id: string }) {
  const [pendente, iniciar] = useTransition()
  return (
    <Button
      size="sm"
      variant="fantasma"
      disabled={pendente}
      onClick={() =>
        iniciar(async () => {
          const r = await dispensarEmailFatura(id)
          if (r.erro) toast.error(r.erro)
          else toast.success('Tirado da lista.')
        })
      }
    >
      <X aria-hidden /> Dispensar
    </Button>
  )
}

/**
 * E-mails de fatura em que a apólice não foi achada (ou que deram erro 5 vezes), para marcar à
 * mão. "Aguardando": quantos ainda estão na fila de leitura.
 */
export function NaoIdentificadas({
  emails,
  aguardando,
}: {
  emails: EmailNaoIdentificado[]
  aguardando: number
}) {
  if (!emails.length && !aguardando) return null
  return (
    <section
      aria-labelledby="titulo-nao-identificadas"
      className="rounded-cartao border-border space-y-3 border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-nao-identificadas" className="font-semibold">
          E-mails de fatura não identificados
        </h2>
        {aguardando > 0 && <Badge tom="destaque">{aguardando} e-mail(s) na fila de leitura</Badge>}
      </div>
      {emails.length ? (
        <>
          <p className="text-muted-foreground text-sm">
            O e-mail parece fatura, mas o número da apólice não foi achado nele nem no PDF. Abra o
            e-mail e marque a fatura na lista abaixo, ou dispense se não for fatura.
          </p>
          <ul className="divide-border divide-y">
            {emails.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.assunto}</p>
                  <p className="text-muted-foreground text-xs">
                    {e.remetente_nome || e.remetente} · {formatarDataHora(e.enviado_em)}
                    {e.situacao === 'erro' && e.ultimo_erro ? ` · ${e.ultimo_erro}` : ''}
                  </p>
                </div>
                {e.email_link ? (
                  <Button asChild size="sm" variant="contorno">
                    <a href={e.email_link} target="_blank" rel="noreferrer">
                      <ExternalLink aria-hidden /> Abrir e-mail
                    </a>
                  </Button>
                ) : (
                  e.email_caixas && (
                    <span className="text-muted-foreground text-xs">
                      Na caixa de {e.email_caixas}
                    </span>
                  )
                )}
                <Dispensar id={e.id} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted-foreground text-sm">
          As faturas da fila são lidas a cada 5 minutos e marcadas sozinhas.
        </p>
      )}
    </section>
  )
}
