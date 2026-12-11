'use client'

import { useActionState, useEffect } from 'react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { salvarConfigIA, type EstadoConfigIA } from '../acoes-ia'

export function ConfigIA({
  ligada,
  modelo,
  cotacao,
}: {
  ligada: boolean
  modelo: string
  cotacao: number
}) {
  const [estado, enviar, enviando] = useActionState<EstadoConfigIA, FormData>(salvarConfigIA, {})
  useEffect(() => {
    if (estado.ok) toast.success('Configuração da IA salva.')
  }, [estado])
  return (
    <form action={enviar} className="grid gap-4 sm:grid-cols-3" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="ia-ligada">IA do Jarvis</Label>
        <Select id="ia-ligada" name="ligada" defaultValue={ligada ? 'sim' : 'nao'}>
          <option value="sim">Ligada</option>
          <option value="nao">Desligada (só comandos)</option>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ia-modelo">Modelo</Label>
        <Select id="ia-modelo" name="modelo" defaultValue={modelo}>
          <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (recomendado)</option>
          <option value="claude-haiku-5-5">Claude Haiku 5.5 (mais barato)</option>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ia-cotacao">Cotação do dólar (R$)</Label>
        <Input
          id="ia-cotacao"
          name="cotacao"
          inputMode="decimal"
          defaultValue={cotacao.toFixed(2).replace('.', ',')}
        />
      </div>
      {estado.erro && (
        <div className="sm:col-span-3">
          <Alert tom="erro">{estado.erro}</Alert>
        </div>
      )}
      <div className="sm:col-span-3">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </form>
  )
}
