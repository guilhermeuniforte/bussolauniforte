import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaRegras, SimuladorComissao } from '@/features/cadastros/componentes/comissoes'
import { contextoCadastros, opcoesRamos, opcoesSeguradoras } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Regras de comissão' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const [{ data }, seguradoras, ramos, { data: parceiros }, { data: corretores }] =
    await Promise.all([
      supabase.from('regras_comissao').select('*, seguradoras(nome), ramos(nome), parceiros(nome)'),
      opcoesSeguradoras(supabase),
      opcoesRamos(supabase),
      supabase.from('parceiros').select('id, nome').eq('ativo', true).order('nome'),
      supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
    ])
  const regras = (data ?? [])
    .map(({ seguradoras: s, ramos: r, parceiros: p, ...regra }) => ({
      ...regra,
      seguradora: s?.nome ?? null,
      ramo: r?.nome ?? null,
      parceiro: p?.nome ?? null,
    }))
    .sort(
      (a, b) =>
        (a.seguradora ?? '').localeCompare(b.seguradora ?? '', 'pt-BR') ||
        (a.ramo ?? '').localeCompare(b.ramo ?? '', 'pt-BR'),
    )
  return (
    <div className="space-y-8">
      <SimuladorComissao seguradoras={seguradoras} ramos={ramos} corretores={corretores ?? []} />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Regras cadastradas</h2>
        <ListaRegras
          regras={regras}
          seguradoras={seguradoras}
          ramos={ramos}
          parceiros={parceiros ?? []}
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
