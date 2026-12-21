import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import {
  ArrowUpRight,
  Building2,
  CalendarSync,
  Download,
  FileSpreadsheet,
  Palette,
  Phone,
  ShieldAlert,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { obterUsuarioAtual } from '@/features/auth/sessao'

export const metadata: Metadata = { title: 'Configurações' }

function Atalho({
  href,
  titulo,
  texto,
  icone: Icone,
}: {
  href: string
  titulo: string
  texto: string
  icone: React.ComponentType<{ className?: string }>
}) {
  return (
    <Link
      href={href}
      className="group rounded-cartao border-border bg-card hover:bg-muted focus-visible:ring-azul-violeta flex items-start gap-4 border p-5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      <span className="bg-background text-estrutura flex size-11 shrink-0 items-center justify-center rounded-full">
        <Icone className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-foreground font-medium">{titulo}</p>
        <p className="text-muted-foreground text-sm">{texto}</p>
      </div>
      <ArrowUpRight className="text-muted-foreground size-5" aria-hidden />
    </Link>
  )
}

async function Conteudo() {
  const perfil = await obterUsuarioAtual()
  const admin = perfil.papel === 'admin'
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Configurações" />
      <div className="grid gap-4 md:grid-cols-2">
        <Atalho
          href="/cadastros"
          titulo="Cadastros"
          texto="Seguradoras, ramos, produtos, parceiros, corretores e regras de comissão"
          icone={Building2}
        />
        <Atalho
          href="/perfil"
          titulo="Meu perfil"
          texto="Seu nome e o tema da interface"
          icone={UserRound}
        />
        <Atalho
          href="/instalar"
          titulo="Instalar o app"
          texto="Use no celular como aplicativo"
          icone={Download}
        />
        <Atalho
          href="/configuracoes/telefones"
          titulo="Telefones úteis da Uniforte"
          texto="0800 de sinistro e contatos da Uniforte"
          icone={Phone}
        />
        <Atalho
          href="/configuracoes/integracoes"
          titulo="Integrações"
          texto="Conecte o seu calendário do Outlook"
          icone={CalendarSync}
        />
        <Atalho
          href="/configuracoes/importacao"
          titulo="Importar planilha"
          texto="Apólices que já existem no sistema da Uniforte"
          icone={FileSpreadsheet}
        />
        <Atalho
          href="/configuracoes/importar-sac"
          titulo="Anexos do SAC"
          texto="Traz os anexos das apólices do SacWeb para a Bússola"
          icone={FileSpreadsheet}
        />
        <Atalho
          href="/sinistros/configuracao"
          titulo="Sinistros: tipos e checklist"
          texto="Documentos pedidos em cada tipo de sinistro"
          icone={ShieldAlert}
        />
        {admin && (
          <>
            <Atalho
              href="/configuracoes/jarvis"
              titulo="Jarvis: inteligência artificial"
              texto="Ligar a IA, modelo e gasto do mês"
              icone={Sparkles}
            />
            <Atalho
              href="/admin/usuarios"
              titulo="Usuários"
              texto="Convites, acessos e links de senha"
              icone={Users}
            />
            <Atalho
              href="/design"
              titulo="Componentes (design)"
              texto="Revise o visual do sistema"
              icone={Palette}
            />
          </>
        )}
      </div>
    </div>
  )
}

export default function PaginaConfiguracoes() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  )
}
