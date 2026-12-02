import { Suspense } from 'react'
import type { Metadata } from 'next'
import { exigirAdmin } from '@/features/auth/sessao'
import { Vitrine } from '@/features/design/vitrine'
import { ehTema } from '@/features/tema/tema'

export const metadata: Metadata = { title: 'Componentes' }

async function Conteudo() {
  const admin = await exigirAdmin()
  return <Vitrine temaInicial={ehTema(admin.tema) ? admin.tema : 'automatico'} />
}

/** Vitrine de componentes para revisar o visual (só o admin). */
export default function PaginaDesign() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  )
}
