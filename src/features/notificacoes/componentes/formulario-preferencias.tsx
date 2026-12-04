'use client'

import { useActionState, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Campo } from '@/features/auth/componentes/campo'
import { salvarPreferencias, type EstadoPreferencias } from '../acoes'
import { TIPOS_NOTIFICACAO, type TipoNotificacao } from '../esquemas'

const classeCaixa = 'size-5 accent-[var(--menu-ativo)]'

export function FormularioPreferencias({
  inicial,
}: {
  inicial: {
    push_ativo: boolean
    tipos_desligados: string[]
    silencio_inicio: string | null
    silencio_fim: string | null
  }
}) {
  const [silencio, setSilencio] = useState(!!inicial.silencio_inicio)
  const [estado, enviar, salvando] = useActionState<EstadoPreferencias, FormData>(async (a, f) => {
    const r = await salvarPreferencias(a, f)
    if (r.ok) toast.success('Preferências salvas.')
    return r
  }, {})
  return (
    <form action={enviar} className="space-y-5">
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          name="push_ativo"
          defaultChecked={inicial.push_ativo}
          className={classeCaixa}
        />
        Receber notificações nos meus aparelhos
      </label>

      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-medium">Quais avisos chegam no aparelho</legend>
        {(Object.keys(TIPOS_NOTIFICACAO) as TipoNotificacao[]).map((t) => (
          <label key={t} className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="tipos_ligados"
              value={t}
              defaultChecked={!inicial.tipos_desligados.includes(t)}
              className={classeCaixa}
            />
            {TIPOS_NOTIFICACAO[t].rotulo}
            {!TIPOS_NOTIFICACAO[t].disponivel && (
              <span className="text-muted-foreground text-xs">(em breve)</span>
            )}
          </label>
        ))}
        <p className="text-muted-foreground text-xs">
          Desligar aqui só para o aviso no aparelho: tudo continua aparecendo no sino.
        </p>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="sr-only">Horário de silêncio</legend>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            name="silencio_ativo"
            checked={silencio}
            onChange={(e) => setSilencio(e.target.checked)}
            className={classeCaixa}
          />
          Horário de silêncio (nada chega no aparelho nesse período)
        </label>
        {silencio && (
          <div className="grid max-w-sm grid-cols-2 gap-3">
            <Campo
              nome="silencio_inicio"
              rotulo="Das"
              type="time"
              defaultValue={inicial.silencio_inicio?.slice(0, 5) ?? '20:00'}
              erro={estado.campos?.silencio_inicio}
            />
            <Campo
              nome="silencio_fim"
              rotulo="Até"
              type="time"
              defaultValue={inicial.silencio_fim?.slice(0, 5) ?? '08:00'}
              erro={estado.campos?.silencio_fim}
            />
          </div>
        )}
        <p className="text-muted-foreground text-xs">
          O que chegar no silêncio é enviado quando ele terminar. Avisos de renovação saem às 8h,
          num resumo quando forem mais de 3.
        </p>
      </fieldset>

      {estado.erro && <p className="text-status-erro text-sm">{estado.erro}</p>}
      <Button type="submit" disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar preferências'}
      </Button>
    </form>
  )
}
