'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, ExternalLink, Mail, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { ROTULO_CATEGORIA } from '@/integrations/email/outlook/emails/reconhecer'
import { desfazerEmail, resolverEmail } from '../acoes'

export type EmailLinha = {
  id: string
  recebido_em: string
  remetente: string
  assunto: string | null
  link_outlook: string | null
  categoria: string
  situacao: string
  resumo: string
  cliente_id: string | null
  cliente: string | null
  apolice_id: string | null
  sinistro_id: string | null
}

const SITUACAO: Record<string, { rotulo: string; tom: TomStatus }> = {
  feito: { rotulo: 'Feito', tom: 'ok' },
  pendente: { rotulo: 'Precisa de você', tom: 'atencao' },
  desfeito: { rotulo: 'Desfeito', tom: 'neutro' },
  resolvido: { rotulo: 'Resolvido', tom: 'neutro' },
}

const dataHora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso))

function Linha({ e }: { e: EmailLinha }) {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const s = SITUACAO[e.situacao] ?? SITUACAO.feito!
  const categoria = ROTULO_CATEGORIA[e.categoria as keyof typeof ROTULO_CATEGORIA] ?? e.categoria
  return (
    <li className="flex flex-col gap-2 px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tom={s.tom}>{s.rotulo}</Badge>
        <Badge tom="destaque">{categoria}</Badge>
        <span className="text-muted-foreground text-xs">{dataHora(e.recebido_em)}</span>
        <span className="text-muted-foreground min-w-0 truncate text-xs">{e.remetente}</span>
      </div>
      <p className="font-medium">{e.assunto || '(sem assunto)'}</p>
      <p className="text-sm">{e.resumo}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {e.cliente_id && (
          <Link
            href={`/clientes/${e.cliente_id}`}
            className="text-estrutura underline-offset-4 hover:underline"
          >
            {e.cliente ?? 'Cliente'}
          </Link>
        )}
        {e.apolice_id && (
          <Link
            href={`/apolices/${e.apolice_id}`}
            className="text-estrutura underline-offset-4 hover:underline"
          >
            Apólice
          </Link>
        )}
        {e.sinistro_id && (
          <Link
            href={`/sinistros/${e.sinistro_id}`}
            className="text-estrutura underline-offset-4 hover:underline"
          >
            Sinistro
          </Link>
        )}
        {e.link_outlook && (
          <a
            href={e.link_outlook}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground inline-flex items-center gap-1 hover:underline"
          >
            Abrir no Outlook <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
        <span className="ml-auto flex gap-1">
          {e.situacao === 'pendente' && (
            <Button
              size="sm"
              variant="contorno"
              disabled={pendente}
              onClick={() =>
                iniciar(async () => {
                  const r = await resolverEmail(e.id)
                  if (r.erro) toast.error(r.erro)
                  else router.refresh()
                })
              }
            >
              <Check aria-hidden /> Já resolvi
            </Button>
          )}
          {e.situacao === 'feito' && (
            <ConfirmarAcao
              titulo="Desfazer o que foi feito?"
              descricao="Os PDFs guardados vão para a lixeira e o endosso, sinistro ou emissão registrados por este e-mail são desfeitos."
              textoConfirmar="Desfazer"
              gatilho={
                <Button size="sm" variant="fantasma">
                  <Undo2 aria-hidden /> Desfazer
                </Button>
              }
              aoConfirmar={async () => {
                const r = await desfazerEmail(e.id)
                if (r.erro) toast.error(r.erro)
                else {
                  toast.success('Desfeito.')
                  router.refresh()
                }
              }}
            />
          )}
        </span>
      </div>
    </li>
  )
}

export function ListaEmails({ emails, vazio }: { emails: EmailLinha[]; vazio: string }) {
  if (!emails.length) return <EstadoVazio icone={Mail} titulo="Nada por aqui" descricao={vazio} />
  return (
    <Card className="p-0">
      <ul className="divide-border divide-y">
        {emails.map((e) => (
          <Linha key={e.id} e={e} />
        ))}
      </ul>
    </Card>
  )
}
