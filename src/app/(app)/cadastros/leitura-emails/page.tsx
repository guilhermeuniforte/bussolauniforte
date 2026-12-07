import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CarregandoLista } from '@/components/padroes/estados'
import { ListaModelosLeitura } from '@/features/cadastros/componentes/leitura-emails'
import { contextoCadastros } from '@/features/cadastros/dados'

export const metadata: Metadata = { title: 'Leitura de e-mails' }

async function Conteudo() {
  const { supabase, podeEditar } = await contextoCadastros()
  const [modelos, seguradoras] = await Promise.all([
    supabase.from('modelos_leitura_email').select('*, seguradoras(nome)').order('criado_em'),
    supabase.from('seguradoras').select('id, nome').eq('ativa', true).order('nome'),
  ])
  return (
    <ListaModelosLeitura
      modelos={(modelos.data ?? []).map((m) => ({ ...m, seguradora: m.seguradoras?.nome ?? null }))}
      seguradoras={seguradoras.data ?? []}
      podeEditar={podeEditar}
    />
  )
}

export default function PaginaLeituraEmails() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
