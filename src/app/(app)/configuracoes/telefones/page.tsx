import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { ListaTelefones } from '@/features/telefones/componentes/telefones'
import { telefonesDaUniforte } from '@/features/telefones/dados'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const metadata: Metadata = { title: 'Telefones úteis da Uniforte' }

async function Conteudo() {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { atendimento, contatos } = await telefonesDaUniforte(supabase)
  // Todos os usuários ativos cadastram telefones da Uniforte (os das seguradoras ficam no cadastro).
  return (
    <div className="space-y-8">
      <ListaTelefones
        tipo="atendimento"
        titulo="Atendimento 24h"
        telefones={atendimento}
        podeEditar
      />
      <ListaTelefones
        tipo="contato"
        titulo="Contatos da Uniforte"
        telefones={contatos}
        podeEditar
      />
    </div>
  )
}

export default function PaginaTelefones() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Telefones úteis da Uniforte"
        descricao="0800 de atendimento e os contatos da Uniforte. Os telefones de cada seguradora ficam em Cadastros → Seguradoras."
        voltarPara="/configuracoes"
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
