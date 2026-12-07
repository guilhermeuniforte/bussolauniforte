import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Alert } from '@/components/ui/alert'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { CartaoOutlook } from '@/features/integracoes/componentes/cartao-outlook'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const metadata: Metadata = { title: 'Integrações' }
// "Sincronizar agora" lê calendário e e-mails: precisa de mais que os 10 s padrão da Vercel.
export const maxDuration = 60

type Params = Promise<Record<string, string | string[] | undefined>>

const AVISOS: Record<string, { tom: 'sucesso' | 'erro' | 'atencao'; texto: string }> = {
  conectado: { tom: 'sucesso', texto: 'Outlook conectado. A primeira sincronização já começou.' },
  negado: {
    tom: 'atencao',
    texto: 'Você não autorizou o acesso ao calendário. Nada foi conectado.',
  },
  erro: { tom: 'erro', texto: 'Não foi possível conectar com a Microsoft. Tente de novo.' },
  'sem-configuracao': {
    tom: 'erro',
    texto:
      'A integração ainda não foi configurada neste ambiente (variáveis MICROSOFT_* na Vercel).',
  },
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('integracoes_outlook')
    .select(
      'email, ativo, conectado_em, ultima_sincronizacao, ultimo_erro, emails_ativo, emails_desde, emails_ultima_leitura',
    )
    .eq('usuario_id', perfil.id)
    .maybeSingle()
  const aviso = typeof p.outlook === 'string' ? AVISOS[p.outlook] : undefined
  return (
    <div className="max-w-3xl space-y-4">
      {aviso && (
        <Alert tom={aviso.tom}>
          {aviso.texto}
          {typeof p.motivo === 'string' && p.outlook === 'erro' && (
            <span className="mt-1 block text-xs opacity-80">Detalhe: {p.motivo.slice(0, 200)}</span>
          )}
        </Alert>
      )}
      <CartaoOutlook conexao={data} />
    </div>
  )
}

export default function PaginaIntegracoes({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Integrações"
        descricao="Cada pessoa conecta a própria conta. A sincronização roda a cada 15 minutos."
      />
      <Suspense fallback={<CarregandoLista linhas={2} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
