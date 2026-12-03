import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaRegras, SimuladorComissao } from '@/features/cadastros/componentes/comissoes'
import {
  contextoCadastros,
  listarProdutos,
  opcoesRamos,
  opcoesSeguradoras,
} from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Regras de comissão' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const [{ data }, seguradoras, ramos, todosProdutos, { data: parceiros }, { data: corretores }] =
    await Promise.all([
      supabase
        .from('regras_comissao')
        .select('*, seguradoras(nome), ramos(nome), parceiros(nome), produtos(nome)'),
      opcoesSeguradoras(supabase),
      opcoesRamos(supabase),
      listarProdutos(supabase),
      supabase.from('parceiros').select('id, nome').eq('ativo', true).order('nome'),
      supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
    ])
  const produtos = todosProdutos
    .filter((p) => p.ativo)
    .map((p) => ({
      id: p.id,
      nome: p.nome,
      seguradora_id: p.seguradora_id,
      seguradora: p.seguradora,
      ramos: p.ramos,
    }))
  const regras = (data ?? [])
    .map(({ seguradoras: s, ramos: r, parceiros: p, produtos: prod, ...regra }) => ({
      ...regra,
      produto: prod?.nome ?? null,
      seguradora: s?.nome ?? null,
      ramo: r?.nome ?? null,
      parceiro: p?.nome ?? null,
    }))
    .sort(
      (a, b) =>
        (a.seguradora ?? '').localeCompare(b.seguradora ?? '', 'pt-BR') ||
        (a.produto ?? '').localeCompare(b.produto ?? '', 'pt-BR') ||
        (a.ramo ?? '').localeCompare(b.ramo ?? '', 'pt-BR'),
    )
  return (
    <div className="space-y-8">
      <SimuladorComissao
        seguradoras={seguradoras}
        ramos={ramos}
        produtos={produtos}
        corretores={corretores ?? []}
      />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Regras cadastradas</h2>
        <ListaRegras
          regras={regras}
          seguradoras={seguradoras}
          ramos={ramos}
          parceiros={parceiros ?? []}
          produtos={produtos}
          podeEditar={podeEditar}
        />
      </section>
    </div>
  )
}

export default function PaginaComissoes() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
