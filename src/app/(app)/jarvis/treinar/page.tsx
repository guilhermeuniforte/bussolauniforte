import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { TreinarJarvis } from '@/features/jarvis/componentes/treinar-jarvis'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const metadata: Metadata = { title: 'Treinar o Jarvis' }

async function Conteudo() {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const [atalhos, naoEntendidas] = await Promise.all([
    supabase
      .from('jarvis_atalhos')
      .select('id, frase, comando, usuario_id, usos')
      .order('usos', { ascending: false })
      .order('frase')
      .limit(300),
    supabase
      .from('jarvis_nao_entendidas')
      .select('id, frase, vezes, ultima_vez')
      .order('vezes', { ascending: false })
      .order('ultima_vez', { ascending: false })
      .limit(30),
  ])
  return <TreinarJarvis atalhos={atalhos.data ?? []} naoEntendidas={naoEntendidas.data ?? []} />
}

export default function PaginaTreinarJarvis() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Treinar o Jarvis"
        descricao="Ensine atalhos com o seu jeito de falar. No modo gratuito ele não usa IA: entende os comandos da lista e os atalhos daqui."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
