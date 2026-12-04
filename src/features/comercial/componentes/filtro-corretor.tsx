'use client'

import { useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'

const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

/** Filtros simples por URL (corretor e, opcionalmente, período). */
export function FiltroCorretor({
  corretores,
  periodos,
}: {
  corretores: { id: string; nome: string }[]
  periodos?: { valor: string; rotulo: string }[]
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [carregando, iniciar] = useTransition()
  function mudar(chave: string, valor: string) {
    const novo = new URLSearchParams(params.toString())
    if (valor) novo.set(chave, valor)
    else novo.delete(chave)
    iniciar(() => router.replace(`${caminho}?${novo}`, { scroll: false }))
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {periodos && (
        <select
          aria-label="Período"
          className={classeSelect}
          value={params.get('periodo') ?? periodos[0].valor}
          onChange={(e) =>
            mudar('periodo', e.target.value === periodos[0].valor ? '' : e.target.value)
          }
        >
          {periodos.map((p) => (
            <option key={p.valor} value={p.valor}>
              {p.rotulo}
            </option>
          ))}
        </select>
      )}
      <select
        aria-label="Corretor"
        className={classeSelect}
        value={params.get('corretor') ?? ''}
        onChange={(e) => mudar('corretor', e.target.value)}
      >
        <option value="">Corretor: todos</option>
        {corretores.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
      {carregando && <Loader2 className="text-muted-foreground size-4 animate-spin" aria-hidden />}
    </div>
  )
}
