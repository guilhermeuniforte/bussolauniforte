'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { ExternalLink, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MASCARAS } from '@/lib/br/mascaras'
import { clienteParaRntrc, gravarRntrc } from '../acoes'

export const URL_ANTT = 'https://consultapublica.antt.gov.br/Site/ConsultaRNTRC.aspx'

/**
 * Consulta ANTT (RNTRC) no Início (Módulo 44). O site da ANTT tem verificação anti-robô, então a
 * consulta é feita lá: o Bússola copia o CPF/CNPJ, abre o site e depois grava o RNTRC no cliente.
 */
export function ConsultaAntt() {
  const [doc, setDoc] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const [cliente, setCliente] = useState<Awaited<ReturnType<typeof clienteParaRntrc>>>(null)
  const [rntrc, setRntrc] = useState('')
  const [pendente, iniciar] = useTransition()

  function abrir() {
    const numero = doc.replace(/\D/g, '')
    if (numero) void navigator.clipboard?.writeText(numero).catch(() => undefined)
    window.open(URL_ANTT, '_blank', 'noopener')
    setAviso(
      numero
        ? 'CPF/CNPJ copiado. No site da ANTT, cole no campo "CPF/CNPJ do transportador", marque a verificação e clique em Consultar.'
        : 'Site da ANTT aberto em outra aba.',
    )
    if (numero.length === 11 || numero.length === 14)
      iniciar(async () => {
        const c = await clienteParaRntrc(numero)
        setCliente(c)
        setRntrc(c?.rntrc ?? '')
      })
  }

  function gravar() {
    if (!cliente) return
    iniciar(async () => {
      const r = await gravarRntrc(cliente.id, rntrc)
      setAviso(r.erro ?? `RNTRC gravado no cadastro de ${cliente.nome}.`)
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="antt_doc">Consulta ANTT (RNTRC)</Label>
          <Input
            id="antt_doc"
            value={doc}
            onChange={(e) => setDoc(MASCARAS['cpf-cnpj'](e.target.value))}
            placeholder="CPF ou CNPJ do transportador"
            inputMode="numeric"
          />
        </div>
        <Button type="button" variant="contorno" onClick={abrir}>
          <ExternalLink aria-hidden /> Consultar na ANTT
        </Button>
      </div>
      {aviso && <p className="text-muted-foreground text-sm">{aviso}</p>}
      {cliente && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1 space-y-1.5">
            <Label htmlFor="antt_rntrc">
              RNTRC de{' '}
              <Link href={`/clientes/${cliente.id}`} className="underline">
                {cliente.nome}
              </Link>
            </Label>
            <Input
              id="antt_rntrc"
              value={rntrc}
              onChange={(e) => setRntrc(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              placeholder="Número que a ANTT mostrar"
            />
          </div>
          <Button type="button" onClick={gravar} disabled={pendente || !rntrc}>
            <Save aria-hidden /> Gravar no cliente
          </Button>
        </div>
      )}
    </div>
  )
}
