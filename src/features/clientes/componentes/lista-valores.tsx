'use client'

import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { mascaraTelefone } from '@/lib/br/mascaras'

/**
 * Vários valores do mesmo tipo (telefones ou e-mails), cada um num campo com o mesmo `name`.
 * A Server Action lê todos com formData.getAll(nome).
 */
export function ListaValores({
  nome,
  rotulo,
  tipo,
  iniciais,
  erro,
  max = 10,
}: {
  nome: string
  rotulo: string
  tipo: 'telefone' | 'email'
  iniciais: string[]
  erro?: string
  max?: number
}) {
  const [itens, setItens] = useState(() =>
    (iniciais.length ? iniciais : ['']).map((v, i) => ({ id: i, valor: v })),
  )
  const [proximo, setProximo] = useState(itens.length)
  const singular = tipo === 'telefone' ? 'telefone' : 'e-mail'

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{rotulo}</legend>
      {itens.map((item, i) => (
        <div key={item.id} className="flex items-center gap-2">
          <Label htmlFor={`${nome}-${item.id}`} className="sr-only">
            {`${rotulo} ${i + 1}`}
          </Label>
          <Input
            id={`${nome}-${item.id}`}
            name={nome}
            type={tipo === 'email' ? 'email' : 'tel'}
            inputMode={tipo === 'email' ? 'email' : 'tel'}
            placeholder={tipo === 'email' ? 'nome@exemplo.com' : '(31) 99999-0000'}
            value={item.valor}
            aria-invalid={erro ? true : undefined}
            onChange={(e) => {
              const v = tipo === 'telefone' ? mascaraTelefone(e.target.value) : e.target.value
              setItens((atual) => atual.map((x) => (x.id === item.id ? { ...x, valor: v } : x)))
            }}
          />
          {itens.length > 1 && (
            <Button
              type="button"
              size="sm"
              variant="fantasma"
              aria-label={`Remover ${singular} ${i + 1}`}
              onClick={() => setItens((atual) => atual.filter((x) => x.id !== item.id))}
            >
              <X aria-hidden />
            </Button>
          )}
        </div>
      ))}
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
      {itens.length < max && (
        <Button
          type="button"
          size="sm"
          variant="fantasma"
          onClick={() => {
            setItens((atual) => [...atual, { id: proximo, valor: '' }])
            setProximo((n) => n + 1)
          }}
        >
          <Plus aria-hidden /> Adicionar {singular}
        </Button>
      )}
    </fieldset>
  )
}
