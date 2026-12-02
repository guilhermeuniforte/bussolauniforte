'use client'

import { useState, useTransition } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { salvarTema } from '@/features/perfil/acoes'
import { aplicarTema, gravarCookieTema, ROTULO_TEMA, TEMAS, type Tema } from './tema'

const ICONES = { claro: Sun, escuro: Moon, automatico: Monitor } as const

/** Seletor Claro | Escuro | Automático em pílulas. Aplica na hora e salva no perfil. */
export function SeletorTema({ temaInicial, className }: { temaInicial: Tema; className?: string }) {
  const [tema, setTema] = useState<Tema>(temaInicial)
  const [, iniciar] = useTransition()

  function escolher(novo: Tema) {
    setTema(novo)
    gravarCookieTema(novo)
    aplicarTema(novo)
    iniciar(async () => {
      const r = await salvarTema(novo)
      if (r.erro) toast.error(r.erro)
    })
  }

  return (
    <div
      role="radiogroup"
      aria-label="Tema"
      className={cn('border-border bg-background inline-flex rounded-full border p-1', className)}
    >
      {TEMAS.map((t) => {
        const Icone = ICONES[t]
        const ativo = t === tema
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => escolher(t)}
            className={cn(
              'focus-visible:ring-azul-violeta inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
              ativo
                ? 'bg-menu-ativo text-menu-ativo-texto'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icone className="size-3.5" aria-hidden />
            {ROTULO_TEMA[t]}
          </button>
        )
      })}
    </div>
  )
}
