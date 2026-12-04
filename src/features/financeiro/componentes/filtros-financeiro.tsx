'use client'

import { useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { deslocarMes, nomeMes } from '@/features/renovacoes/esquemas'

type Opcao = { valor: string; rotulo: string }

const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

/** Mês (com setas) + filtros em lista, guardados no endereço da página. */
export function FiltrosFinanceiro({
  mes,
  permitirTodos = false,
  filtros = [],
}: {
  mes: string | null
  permitirTodos?: boolean
  filtros?: { chave: string; rotulo: string; opcoes: Opcao[]; todos?: string }[]
}) {
  const router = useRouter()
  const caminho = usePathname()
  const params = useSearchParams()
  const [carregando, iniciar] = useTransition()
  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())

  function aplicar(m: Record<string, string | null>) {
    const novo = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(m)) {
      if (v) novo.set(k, v)
      else novo.delete(k)
    }
    iniciar(() => router.replace(`${caminho}?${novo}`, { scroll: false }))
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="border-border flex items-center rounded-full border">
        <Button
          variant="fantasma"
          size="sm"
          aria-label="Mês anterior"
          onClick={() => aplicar({ mes: deslocarMes(mes ?? hoje, -1) })}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <span className="min-w-40 text-center text-sm font-medium" aria-live="polite">
          {mes ? nomeMes(mes) : 'Todos os meses'}
        </span>
        <Button
          variant="fantasma"
          size="sm"
          aria-label="Próximo mês"
          onClick={() => aplicar({ mes: deslocarMes(mes ?? hoje, 1) })}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      {permitirTodos && mes && (
        <Button variant="fantasma" size="sm" onClick={() => aplicar({ mes: 'todos' })}>
          Todos os meses
        </Button>
      )}
      {filtros.map((f) => (
        <select
          key={f.chave}
          aria-label={f.rotulo}
          className={classeSelect}
          value={params.get(f.chave) ?? ''}
          onChange={(e) => aplicar({ [f.chave]: e.target.value || null })}
        >
          <option value="">{f.todos ?? `${f.rotulo}: todos`}</option>
          {f.opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      ))}
      {carregando && <Loader2 className="text-muted-foreground size-4 animate-spin" aria-hidden />}
    </div>
  )
}
