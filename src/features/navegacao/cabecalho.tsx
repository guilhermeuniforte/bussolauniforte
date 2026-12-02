'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { Bell, Download, LogOut, Settings, UserRound } from 'lucide-react'
import { Marca } from '@/components/marca'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { BotaoBusca } from '@/features/busca/busca-global'
import { SeletorTema } from '@/features/tema/seletor-tema'
import { sair } from '@/features/auth/acoes'
import type { Tema } from '@/features/tema/tema'

export type UsuarioCabecalho = {
  nome: string
  email: string
  papel: 'admin' | 'corretor'
  tema: Tema
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return (
    (partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')
  ).toUpperCase()
}

const botaoRedondo =
  'relative flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-azul-violeta focus-visible:outline-none'

function Notificacoes() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={botaoRedondo} aria-label="Notificações">
        <Bell className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80">
        <DropdownMenuLabel className="font-semibold">Notificações</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="text-muted-foreground px-3 py-6 text-center text-sm">
          Nenhuma notificação por enquanto.
          <br />
          Alertas de renovação chegam no Módulo 7.
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MenuUsuario({ usuario }: { usuario: UsuarioCabecalho }) {
  const [saindo, iniciar] = useTransition()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="bg-menu-ativo text-menu-ativo-texto focus-visible:ring-azul-violeta flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        aria-label={`Menu de ${usuario.nome}`}
      >
        {iniciais(usuario.nome)}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        <DropdownMenuLabel>
          <p className="text-foreground font-semibold">{usuario.nome}</p>
          <p className="text-muted-foreground truncate text-xs">{usuario.email}</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {usuario.papel === 'admin' ? 'Administrador' : 'Corretor'}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="px-3 py-2">
          <p className="text-muted-foreground mb-2 text-xs">Tema</p>
          <SeletorTema temaInicial={usuario.tema} />
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/perfil">
            <UserRound /> Meu perfil
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/configuracoes">
            <Settings /> Configurações
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/instalar">
            <Download /> Instalar o app
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={saindo} onSelect={() => iniciar(() => sair())}>
          <LogOut /> {saindo ? 'Saindo…' : 'Sair'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Cabeçalho das telas logadas: busca global, notificações e menu do usuário. */
export function Cabecalho({ usuario }: { usuario: UsuarioCabecalho }) {
  return (
    <header className="border-border bg-background/90 sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 md:px-6 lg:px-8">
        <Link href="/" aria-label="Início" className="md:hidden">
          <Marca tamanho={36} comNome={false} />
        </Link>
        <div className="flex flex-1 justify-start">
          <BotaoBusca />
        </div>
        <Notificacoes />
        <MenuUsuario usuario={usuario} />
      </div>
    </header>
  )
}
