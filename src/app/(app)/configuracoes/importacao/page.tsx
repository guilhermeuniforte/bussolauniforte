import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import {
  HistoricoImportacoes,
  type ImportacaoLinha,
} from '@/features/importacao/componentes/historico-importacoes'
import { ImportarPlanilha } from '@/features/importacao/componentes/importar-planilha'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const metadata: Metadata = { title: 'Importar planilha' }
// Cada bloco de gravação é uma chamada; o limite maior evita corte em planilhas grandes.
export const maxDuration = 60

type Relatorio = {
  linha: number
  cliente: string
  numero: string
  motivo: string | null
  situacao: string
}[]

async function Historico() {
  const perfil = await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('importacoes')
    .select(
      'id, arquivo, situacao, criado_em, usuario_id, erro, totais, relatorio, perfis!importacoes_usuario_id_fkey(nome)',
    )
    .order('criado_em', { ascending: false })
    .limit(20)
  const itens: ImportacaoLinha[] = (data ?? []).map((i) => ({
    id: i.id,
    arquivo: i.arquivo,
    situacao: i.situacao,
    criado_em: i.criado_em,
    usuario: (i.perfis as { nome: string | null } | null)?.nome ?? null,
    pode_desfazer: i.usuario_id === perfil.id || perfil.papel === 'admin',
    erro: i.erro,
    totais: (i.totais ?? {}) as Record<string, number>,
    nao_entraram: ((i.relatorio ?? []) as Relatorio).filter((l) => l.situacao !== 'importada'),
  }))
  return <HistoricoImportacoes itens={itens} />
}

export default function PaginaImportacao() {
  return (
    <div className="max-w-4xl space-y-6">
      <CabecalhoPagina
        titulo="Importar planilha"
        descricao="Traga as apólices que já existem no sistema da Uniforte: você confere tudo antes de gravar."
      />
      <ImportarPlanilha />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Importações feitas</h2>
        <Suspense fallback={<CarregandoLista linhas={2} />}>
          <Historico />
        </Suspense>
      </section>
    </div>
  )
}
