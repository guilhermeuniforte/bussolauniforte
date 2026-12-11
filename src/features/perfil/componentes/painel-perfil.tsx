'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, Camera, Download, LogOut, Settings, Share2, Trash2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { sair } from '@/features/auth/acoes'
import { AtivarPush } from '@/features/notificacoes/componentes/ativar-push'
import { InstrucoesInstalar } from '@/features/pwa/instrucoes-instalar'
import { SeletorTema } from '@/features/tema/seletor-tema'
import type { Tema } from '@/features/tema/tema'
import { apagarAvatar } from '@/lib/storage/navegador'
import { definirFoto } from '../acoes'
import { linkWhatsApp, mensagemCompartilhar } from '../recorte'
import { Avatar } from './avatar'
import { EditorFoto } from './editor-foto'

export type UsuarioPerfil = {
  id: string
  nome: string
  email: string
  papel: 'admin' | 'corretor'
  tema: Tema
  fotoUrl: string | null
  fotoCaminho: string | null
}

function Secao({
  titulo,
  icone: Icone,
  children,
}: {
  titulo: string
  icone: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <section className="border-border space-y-3 border-t pt-4">
      <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
        <Icone className="text-muted-foreground size-4" /> {titulo}
      </h3>
      {children}
    </section>
  )
}

/** Painel de perfil (clique na foto/inicial no cabeçalho). */
export function PainelPerfil({ usuario }: { usuario: UsuarioPerfil }) {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState(false)
  const [ocupado, iniciar] = useTransition()

  function compartilhar() {
    const url = window.location.origin
    if (navigator.share) {
      navigator
        .share({ title: 'Bússola', text: mensagemCompartilhar(url), url })
        .catch(() => undefined)
    } else {
      window.open(linkWhatsApp(url), '_blank', 'noopener')
    }
  }

  function removerFoto() {
    iniciar(async () => {
      const r = await definirFoto(null)
      if (r.erro) return void toast.error(r.erro)
      if (usuario.fotoCaminho) await apagarAvatar(usuario.fotoCaminho)
      toast.success('Foto removida.')
      router.refresh()
    })
  }

  return (
    <>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogTrigger
          className="focus-visible:ring-azul-violeta rounded-full focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          aria-label={`Perfil de ${usuario.nome}`}
        >
          <Avatar nome={usuario.nome} fotoUrl={usuario.fotoUrl} />
        </DialogTrigger>
        <DialogContent
          lado="direita"
          className="space-y-4 px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        >
          <DialogTitle className="sr-only">Meu perfil</DialogTitle>
          <div className="flex flex-col items-center gap-3 text-center">
            <button
              type="button"
              onClick={() => setEditando(true)}
              className="group relative rounded-full"
              aria-label="Trocar a foto"
            >
              <Avatar nome={usuario.nome} fotoUrl={usuario.fotoUrl} tamanho={96} />
              <span className="bg-laranja absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full text-white shadow">
                <Camera className="size-4" aria-hidden />
              </span>
            </button>
            <div>
              <p className="text-foreground font-semibold">{usuario.nome}</p>
              <p className="text-muted-foreground text-xs">{usuario.email}</p>
              <p className="text-muted-foreground text-xs">
                {usuario.papel === 'admin' ? 'Administrador' : 'Corretor'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="contorno" onClick={() => setEditando(true)}>
                <Camera aria-hidden /> {usuario.fotoUrl ? 'Trocar foto' : 'Adicionar foto'}
              </Button>
              {usuario.fotoUrl && (
                <Button size="sm" variant="fantasma" disabled={ocupado} onClick={removerFoto}>
                  <Trash2 aria-hidden /> Remover
                </Button>
              )}
            </div>
          </div>

          <Secao titulo="Tema" icone={Settings}>
            <SeletorTema temaInicial={usuario.tema} />
          </Secao>

          <Secao titulo="Notificações neste aparelho" icone={Bell}>
            <AtivarPush />
            <Link
              href="/notificacoes/preferencias"
              onClick={() => setAberto(false)}
              className="text-estrutura text-sm underline-offset-4 hover:underline"
            >
              Escolher o que recebo
            </Link>
          </Secao>

          <Secao titulo="Instalar o app" icone={Download}>
            <InstrucoesInstalar />
          </Secao>

          <Secao titulo="Compartilhar o app" icone={Share2}>
            <p className="text-muted-foreground text-sm">
              Mande o link do Bússola para alguém da equipe.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={compartilhar}>
                <Share2 aria-hidden /> Compartilhar
              </Button>
              <Button
                size="sm"
                variant="contorno"
                onClick={() =>
                  window.open(linkWhatsApp(window.location.origin), '_blank', 'noopener')
                }
              >
                Enviar pelo WhatsApp
              </Button>
            </div>
          </Secao>

          <div className="border-border space-y-1 border-t pt-4">
            <Button asChild variant="fantasma" className="w-full justify-start">
              <Link href="/perfil" onClick={() => setAberto(false)}>
                <UserRound aria-hidden /> Meus dados
              </Link>
            </Button>
            <Button asChild variant="fantasma" className="w-full justify-start">
              <Link href="/configuracoes" onClick={() => setAberto(false)}>
                <Settings aria-hidden /> Configurações
              </Link>
            </Button>
            <Button
              variant="fantasma"
              className="w-full justify-start"
              disabled={ocupado}
              onClick={() => iniciar(() => sair())}
            >
              <LogOut aria-hidden /> Sair
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <EditorFoto
        usuarioId={usuario.id}
        fotoAtual={usuario.fotoCaminho}
        aberto={editando}
        aoFechar={() => setEditando(false)}
      />
    </>
  )
}
