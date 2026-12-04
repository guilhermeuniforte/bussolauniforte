import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { AtivarPush } from '@/features/notificacoes/componentes/ativar-push'
import { FormularioPreferencias } from '@/features/notificacoes/componentes/formulario-preferencias'
import { ListaAparelhos } from '@/features/notificacoes/componentes/lista-aparelhos'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const metadata: Metadata = { title: 'Minhas notificações' }

async function Conteudo() {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const [{ data: pref }, { data: aparelhos }] = await Promise.all([
    supabase.from('preferencias_notificacao').select('*').eq('usuario_id', perfil.id).maybeSingle(),
    supabase
      .from('push_inscricoes')
      .select('id, aparelho, criado_em, ultimo_envio_em')
      .eq('usuario_id', perfil.id)
      .order('criado_em', { ascending: false }),
  ])
  return (
    <div className="max-w-2xl space-y-6">
      <Card className="space-y-4">
        <div>
          <CardTitle>Neste aparelho</CardTitle>
          <CardDescription className="mt-1">
            O aviso aparece mesmo com a Bússola fechada, só com o mínimo (ex.: “2 renovações vencem
            hoje”), sem nome de cliente, CPF ou valores. Ative em cada aparelho que quiser usar.
          </CardDescription>
        </div>
        <AtivarPush />
      </Card>
      <Card className="space-y-4">
        <CardTitle>Preferências</CardTitle>
        <FormularioPreferencias
          inicial={{
            push_ativo: pref?.push_ativo ?? true,
            tipos_desligados: pref?.tipos_desligados ?? [],
            silencio_inicio: pref?.silencio_inicio ?? null,
            silencio_fim: pref?.silencio_fim ?? null,
          }}
        />
      </Card>
      <Card className="space-y-2">
        <CardTitle>Meus aparelhos</CardTitle>
        <ListaAparelhos aparelhos={aparelhos ?? []} />
      </Card>
    </div>
  )
}

export default function PaginaPreferenciasNotificacao() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Minhas notificações" voltarPara="/notificacoes" />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
