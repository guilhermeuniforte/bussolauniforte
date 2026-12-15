'use client'

import { useTransition } from 'react'
import { CalendarSync, RefreshCw, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { desconectarOutlook, sincronizarOutlookAgora } from '../acoes'

export type ConexaoOutlook = {
  email: string
  ativo: boolean
  conectado_em: string
  ultima_sincronizacao: string | null
  ultimo_erro: string | null
  emails_ativo: boolean
  emails_desde: string | null
  emails_ultima_leitura: string | null
}

const dataHora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso))

export function CartaoOutlook({ conexao }: { conexao: ConexaoOutlook | null }) {
  const [pendente, iniciar] = useTransition()
  return (
    <Card className="space-y-4 p-6">
      <div className="flex items-start gap-4">
        <span className="bg-background text-estrutura flex size-11 shrink-0 items-center justify-center rounded-full">
          <CalendarSync className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-estrutura font-semibold">Calendário do Outlook</h2>
            {conexao ? (
              <Badge tom={conexao.ativo ? 'ok' : 'erro'}>
                {conexao.ativo ? 'Conectado' : 'Reconectar'}
              </Badge>
            ) : (
              <Badge tom="neutro">Desconectado</Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Seus compromissos da Bússola vão para o seu calendário do Outlook, e o que você marca lá
            aparece aqui. Compromissos particulares aparecem para os colegas com a marca de
            particular. A Bússola não lê seus e-mails.
          </p>
        </div>
      </div>

      {conexao && (
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground inline">Conta: </dt>
            <dd className="inline font-medium">{conexao.email}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground inline">Leitura de e-mails: </dt>
            <dd className="inline">
              {conexao.emails_ativo
                ? `ligada desde ${conexao.emails_desde ? dataHora(conexao.emails_desde) : 'agora'}`
                : 'desligada (conecte de novo para liberar)'}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground inline">Última sincronização: </dt>
            <dd className="inline">
              {conexao.ultima_sincronizacao ? dataHora(conexao.ultima_sincronizacao) : 'ainda não'}
            </dd>
          </div>
        </dl>
      )}
      {conexao?.ultimo_erro && <Alert tom="erro">{conexao.ultimo_erro}</Alert>}

      <div className="flex flex-wrap gap-2">
        {(!conexao || !conexao.ativo) && (
          <Button asChild>
            {/* Link comum (não <Link>): a rota redireciona para o login da Microsoft. */}
            <a href="/api/integracoes/outlook/conectar">
              {conexao ? 'Conectar de novo' : 'Conectar com a Microsoft'}
            </a>
          </Button>
        )}
        {conexao?.ativo && (
          <Button
            variant="contorno"
            disabled={pendente}
            onClick={() =>
              iniciar(async () => {
                const r = await sincronizarOutlookAgora()
                if (r.erro) toast.error(r.erro)
                else toast.success(r.mensagem ?? 'Sincronizado.')
              })
            }
          >
            <RefreshCw className={pendente ? 'animate-spin' : undefined} aria-hidden />
            {pendente ? 'Sincronizando…' : 'Sincronizar agora'}
          </Button>
        )}
        {conexao && (
          <ConfirmarAcao
            titulo="Desconectar o Outlook?"
            descricao="A sincronização para. Os compromissos que já estão na Bússola e no Outlook continuam onde estão."
            textoConfirmar="Desconectar"
            gatilho={
              <Button variant="fantasma" className="text-status-erro">
                <Unplug aria-hidden /> Desconectar
              </Button>
            }
            aoConfirmar={async () => {
              const r = await desconectarOutlook()
              if (r.erro) toast.error(r.erro)
              else toast.success('Outlook desconectado.')
            }}
          />
        )}
      </div>
    </Card>
  )
}
