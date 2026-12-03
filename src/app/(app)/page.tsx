import { Suspense } from 'react'
import Link from 'next/link'
import { ArrowUpRight, CalendarCheck, FileText, RefreshCw, Users, Wallet } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { PendenciasDocumentos } from '@/features/documentos/componentes/pendencias-documentos'

type Parametros = Promise<{ aviso?: string }>

const PROXIMOS = [
  { titulo: 'Apólices', texto: 'Apólices, endossos e averbações', modulo: 6, icone: FileText },
  { titulo: 'Renovações', texto: 'O que vence e alertas no celular', modulo: 7, icone: RefreshCw },
  { titulo: 'Financeiro', texto: 'Parcelas e comissões', modulo: 8, icone: Wallet },
  { titulo: 'Meu dia', texto: 'Tarefas e agenda', modulo: 10, icone: CalendarCheck },
]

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
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date())

  return (
    <div className="space-y-6">
      {aviso === 'sem-permissao' && <Alert tom="erro">Essa área é só do administrador.</Alert>}

      {/* Faixa do topo em gradiente marinho → laranja */}
      <section className="rounded-cartao from-marinho via-azul-violeta to-laranja relative overflow-hidden bg-linear-to-br p-6 text-white sm:p-8">
        <p className="text-sm text-white/80 first-letter:uppercase">{hoje}</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">
          {saudacao()}, {primeiroNome}!
        </h1>
        <p className="mt-2 max-w-xl text-sm text-white/85">
          Aqui vai aparecer o resumo do seu dia: renovações, parcelas em atraso e tarefas. A Bússola
          está sendo construída módulo a módulo.
        </p>
      </section>

      <Suspense fallback={null}>
        <PendenciasDocumentos />
      </Suspense>

      <section>
        <h2 className="text-estrutura mb-3 text-lg font-semibold">Próximas telas</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {PROXIMOS.map(({ titulo, texto, modulo, icone: Icone }) => (
            <div
              key={titulo}
              className="rounded-cartao border-border bg-card flex items-start gap-4 border p-5"
            >
              <span className="bg-background text-estrutura flex size-11 shrink-0 items-center justify-center rounded-full">
                <Icone className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-foreground font-medium">{titulo}</p>
                <p className="text-muted-foreground text-sm">{texto}</p>
                <p className="text-muted-foreground mt-2 text-xs">Chega no Módulo {modulo}</p>
              </div>
            </div>
          ))}
          {perfil.papel === 'admin' && (
            <Link
              href="/admin/usuarios"
              className="group rounded-cartao border-border bg-card hover:bg-muted flex items-start gap-4 border p-5 transition-colors"
            >
              <span className="bg-menu-ativo text-menu-ativo-texto flex size-11 shrink-0 items-center justify-center rounded-full">
                <Users className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-foreground font-medium">Usuários</p>
                <p className="text-muted-foreground text-sm">Convide e gerencie a equipe</p>
              </div>
              <ArrowUpRight className="text-muted-foreground size-5 transition-transform group-hover:-translate-y-0.5" />
            </Link>
          )}
        </div>
      </section>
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
