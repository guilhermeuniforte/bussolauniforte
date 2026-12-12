'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MASCARAS, type TipoMascara } from '@/lib/br/mascaras'

const TECLADO: Record<TipoMascara, React.HTMLAttributes<HTMLInputElement>['inputMode']> = {
  cpf: 'numeric',
  cnpj: 'text',
  'cpf-cnpj': 'text',
  telefone: 'tel',
  'telefone-util': 'tel',
  cep: 'numeric',
  placa: 'text',
  data: 'numeric',
  moeda: 'numeric',
}

const EXEMPLO: Record<TipoMascara, string> = {
  cpf: '000.000.000-00',
  cnpj: '00.000.000/0000-00',
  'cpf-cnpj': 'CPF ou CNPJ',
  telefone: '(00) 00000-0000',
  'telefone-util': '0800-000-0000',
  cep: '00000-000',
  placa: 'ABC1D23',
  data: 'dd/mm/aaaa',
  moeda: 'R$ 0,00',
}

/**
 * Campo com máscara brasileira (CPF, CNPJ, telefone, CEP, placa, data, moeda).
 * Funciona dentro de <form> com Server Actions: o valor enviado é o texto formatado.
 */
export function CampoMascara({
  nome,
  rotulo,
  mascara,
  erro,
  valorInicial = '',
  ajuda,
  ...props
}: Omit<React.ComponentProps<typeof Input>, 'onChange' | 'value' | 'defaultValue'> & {
  nome: string
  rotulo: string
  mascara: TipoMascara
  erro?: string
  valorInicial?: string
  ajuda?: string
}) {
  const formatar = MASCARAS[mascara]
  const [valor, setValor] = useState(() => formatar(valorInicial))
  const idAjuda = `${nome}-ajuda`

  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input
        id={nome}
        name={nome}
        value={valor}
        onChange={(e) => setValor(formatar(e.target.value))}
        inputMode={TECLADO[mascara]}
        placeholder={EXEMPLO[mascara]}
        autoCapitalize={mascara === 'placa' || mascara.includes('cnpj') ? 'characters' : 'off'}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro || ajuda ? idAjuda : undefined}
        {...props}
      />
      {(erro || ajuda) && (
        <p
          id={idAjuda}
          className={erro ? 'text-status-erro text-sm' : 'text-muted-foreground text-xs'}
        >
          {erro ?? ajuda}
        </p>
      )}
    </div>
  )
}
