import { Suspense } from 'react'
import { CarregandoLista } from '@/components/padroes/estados'
import { Alert } from '@/components/ui/alert'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { PendenciasDocumentos } from '@/features/documentos/componentes/pendencias-documentos'
import { AreasInicio } from '@/features/painel/componentes/areas-inicio'
import { ConsultaCnpj } from '@/features/consulta-cnpj/componentes/consulta-cnpj'
import { AvisoAtivarLembretes } from '@/features/notificacoes/componentes/aviso-ativar-lembretes'

type Parametros = Promise<{ aviso?: string }>

function saudacao() {
  const hora = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  )
  return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
}

async function Inicio({ searchParams }: { searchParams: Parametros }) {
  const [perfil, { aviso }] = await Promise.all([obterUsuarioAtual(), searchParams])
  const primeiroNome = perfil.nome.split(' ')[0]
  const hoje = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date())

  return (
    <div className="space-y-6">
      {aviso === 'sem-permissao' && <Alert tom="erro">Essa área é só do administrador.</Alert>}

      <header>
        <p className="text-muted-foreground text-sm first-letter:uppercase">{hoje}</p>
        <h1 className="text-estrutura mt-1 text-2xl font-semibold sm:text-3xl">
          {saudacao()}, {primeiroNome}.
        </h1>
        <p className="text-muted-foreground mt-1 text-base sm:text-lg">
          O que você faz além de sucesso?
        </p>
      </header>

      <AvisoAtivarLembretes />

      <ConsultaCnpj />

      <Suspense fallback={<CarregandoLista linhas={4} />}>
        <AreasInicio />
      </Suspense>

      <Suspense fallback={null}>
        <PendenciasDocumentos />
      </Suspense>
    </div>
  )
}

export default function PaginaInicial({ searchParams }: { searchParams: Parametros }) {
  return (
    <Suspense fallback={null}>
      <Inicio searchParams={searchParams} />
    </Suspense>
  )
}
