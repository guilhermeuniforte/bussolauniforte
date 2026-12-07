'use client'

import { useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { PERIODOS } from '@/features/comercial/periodo'
import { AGRUPAMENTOS } from '../opcoes'

const classe =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

export function FiltrosRelatorio({ corretores }: { corretores: { id: string; nome: string }[] }) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [carregando, iniciar] = useTransition()
  function mudar(chave: string, valor: string, padrao: string) {
    const novo = new URLSearchParams(params.toString())
    if (valor && valor !== padrao) novo.set(chave, valor)
    else novo.delete(chave)
    iniciar(() => router.replace(`${caminho}${novo.size ? `?${novo}` : ''}`, { scroll: false }))
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Período"
        className={classe}
        value={params.get('periodo') ?? 'mes'}
        onChange={(e) => mudar('periodo', e.target.value, 'mes')}
      >
        {PERIODOS.map((p) => (
          <option key={p.valor} value={p.valor}>
            {p.rotulo}
          </option>
        ))}
      </select>
      <select
        aria-label="Agrupar por"
        className={classe}
        value={params.get('agrupar') ?? 'mes'}
        onChange={(e) => mudar('agrupar', e.target.value, 'mes')}
      >
        {Object.entries(AGRUPAMENTOS).map(([k, r]) => (
          <option key={k} value={k}>
            Por {r.toLowerCase()}
          </option>
        ))}
      </select>
      <select
        aria-label="Corretor"
        className={classe}
        value={params.get('corretor') ?? ''}
        onChange={(e) => mudar('corretor', e.target.value, '')}
      >
        <option value="">Todos os corretores</option>
        {corretores.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
      {carregando && (
        <Loader2 className="text-muted-foreground size-4 animate-spin" aria-label="Carregando" />
      )}
    </div>
  )
}
