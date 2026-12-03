'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EstadoVazio } from '@/components/padroes/estados'

export type AbaFicha = {
  valor: string
  rotulo: string
  conteudo?: React.ReactNode
  emBreveModulo?: number
  contador?: number
}

/** Abas da ficha do cliente; a aba aberta fica no endereço (?aba=bens) para voltar nela. */
export function AbasFicha({ abas }: { abas: AbaFicha[] }) {
  const params = useSearchParams()
  const router = useRouter()
  const atual = abas.some((a) => a.valor === params.get('aba')) ? params.get('aba')! : abas[0].valor

  return (
    <Tabs
      value={atual}
      onValueChange={(v) => {
        const novo = new URLSearchParams(params.toString())
        novo.set('aba', v)
        router.replace(`?${novo.toString()}`, { scroll: false })
      }}
    >
      <TabsList className="w-full sm:w-auto">
        {abas.map((a) => (
          <TabsTrigger key={a.valor} value={a.valor}>
            {a.rotulo}
            {a.contador ? <span className="text-xs opacity-70">{a.contador}</span> : null}
            {a.emBreveModulo ? <span className="text-[10px] opacity-60">em breve</span> : null}
          </TabsTrigger>
        ))}
      </TabsList>
      {abas.map((a) => (
        <TabsContent key={a.valor} value={a.valor}>
          {a.emBreveModulo ? (
            <EstadoVazio
              titulo={`${a.rotulo}: em breve`}
              descricao={`Esta aba chega no Módulo ${a.emBreveModulo}.`}
            />
          ) : (
            a.conteudo
          )}
        </TabsContent>
      ))}
    </Tabs>
  )
}
