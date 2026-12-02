import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { FormularioNome } from '@/features/perfil/formulario-nome'
import { SeletorTema } from '@/features/tema/seletor-tema'
import { ehTema } from '@/features/tema/tema'

export const metadata: Metadata = { title: 'Meu perfil' }

async function Conteudo() {
  const perfil = await obterUsuarioAtual()
  return (
    <div className="max-w-2xl space-y-6">
      <CabecalhoPagina titulo="Meu perfil" voltarPara="/configuracoes" />
      <Card className="space-y-4">
        <div>
          <CardTitle>Dados</CardTitle>
          <CardDescription className="mt-1">
            {perfil.email} · {perfil.papel === 'admin' ? 'Administrador' : 'Corretor'}
          </CardDescription>
        </div>
        <FormularioNome nomeAtual={perfil.nome} />
      </Card>
      <Card className="space-y-4">
        <div>
          <CardTitle>Tema</CardTitle>
          <CardDescription className="mt-1">
            Fica salvo no seu perfil e vale em todos os aparelhos. &quot;Automático&quot; segue o
            claro/escuro do aparelho.
          </CardDescription>
        </div>
        <SeletorTema temaInicial={ehTema(perfil.tema) ? perfil.tema : 'automatico'} />
      </Card>
    </div>
  )
}

export default function PaginaPerfil() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  )
}
