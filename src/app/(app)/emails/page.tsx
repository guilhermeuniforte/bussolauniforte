import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Alert } from '@/components/ui/alert'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { ListaEmails } from '@/features/emails/componentes/lista-emails'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'E-mails lidos' }

type Params = Promise<Record<string, string | string[] | undefined>>
const ABAS = [
  { valor: 'pendentes', rotulo: 'Precisam de você', filtro: ['pendente'] },
  { valor: 'feitos', rotulo: 'Feitos', filtro: ['feito'] },
  { valor: 'todos', rotulo: 'Todos', filtro: ['feito', 'pendente', 'desfeito', 'resolvido'] },
] as const

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const aba = ABAS.find((a) => a.valor === p.ver) ?? ABAS[0]
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const [emails, conexao, contagem] = await Promise.all([
    supabase
      .from('emails_processados')
      .select(
        'id, recebido_em, remetente, assunto, link_outlook, categoria, situacao, resumo, cliente_id, apolice_id, sinistro_id, clientes(nome)',
      )
      .in('situacao', [...aba.filtro])
      .order('recebido_em', { ascending: false })
      .limit(200),
    supabase
      .from('integracoes_outlook')
      .select('ativo, emails_ativo, emails_desde, emails_ultima_leitura')
      .eq('usuario_id', perfil.id)
      .maybeSingle(),
    supabase
      .from('emails_processados')
      .select('id', { count: 'exact', head: true })
      .eq('situacao', 'pendente'),
  ])
  const c = conexao.data
  return (
    <div className="space-y-4">
      {!c ? (
        <Alert tom="info">
          Conecte o seu Outlook em{' '}
          <Link href="/configuracoes/integracoes" className="underline">
            Configurações → Integrações
          </Link>{' '}
          para a Bússola ler os e-mails de seguro.
        </Alert>
      ) : !c.emails_ativo ? (
        <Alert tom="atencao">
          A leitura de e-mails ainda não está ligada para a sua conta.{' '}
          <Link href="/configuracoes/integracoes" className="underline">
            Conecte de novo
          </Link>{' '}
          para liberar.
        </Alert>
      ) : null}
      <nav aria-label="Situação" className="flex flex-wrap gap-2">
        {ABAS.map((a) => (
          <Link
            key={a.valor}
            href={a.valor === 'pendentes' ? '/emails' : `/emails?ver=${a.valor}`}
            aria-current={aba.valor === a.valor ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full border px-4 text-sm',
              aba.valor === a.valor
                ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {a.rotulo}
            {a.valor === 'pendentes' && contagem.count ? ` (${contagem.count})` : ''}
          </Link>
        ))}
      </nav>
      <ListaEmails
        emails={(emails.data ?? []).map((e) => ({ ...e, cliente: e.clientes?.nome ?? null }))}
        vazio={
          aba.valor === 'pendentes'
            ? 'Nenhum e-mail esperando por você.'
            : 'Quando chegarem e-mails de seguradoras ou clientes, o que a Bússola fizer aparece aqui.'
        }
      />
    </div>
  )
}

export default function PaginaEmails({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="E-mails lidos"
        descricao="O que a Bússola fez sozinha com os e-mails de seguro da sua caixa de entrada, e o que precisa de você. Só você vê os seus."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
