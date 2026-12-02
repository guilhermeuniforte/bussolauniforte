import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Alert } from '@/components/ui/alert'
import { MolduraAutenticacao } from '@/features/auth/componentes/moldura'
import { FormularioEntrar } from '@/features/auth/componentes/formulario-entrar'
import { AVISOS_LOGIN } from '@/features/auth/avisos'

export const metadata: Metadata = { title: 'Entrar' }

type Parametros = Promise<{ proxima?: string; aviso?: string }>

// O formulário é estático (aparece na hora); só o aviso e o destino vêm da URL.
async function Aviso({ searchParams }: { searchParams: Parametros }) {
  const { aviso } = await searchParams
  const mensagem = aviso ? AVISOS_LOGIN[aviso] : undefined
  return mensagem ? (
    <Alert tom="info" className="mb-4">
      {mensagem}
    </Alert>
  ) : null
}

async function Destino({ searchParams }: { searchParams: Parametros }) {
  const { proxima } = await searchParams
  return proxima ? <input type="hidden" name="proxima" value={proxima} /> : null
}

export default function PaginaEntrar({ searchParams }: { searchParams: Parametros }) {
  return (
    <MolduraAutenticacao titulo="Entrar" descricao="Use o e-mail e a senha do seu acesso.">
      <Suspense fallback={null}>
        <Aviso searchParams={searchParams} />
      </Suspense>
      <FormularioEntrar>
        <Suspense fallback={null}>
          <Destino searchParams={searchParams} />
        </Suspense>
      </FormularioEntrar>
    </MolduraAutenticacao>
  )
}
