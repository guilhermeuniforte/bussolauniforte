'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Command } from 'cmdk'
import {
  Bot,
  Building2,
  Download,
  FileText,
  Loader2,
  Moon,
  Search,
  Sun,
  UserRound,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { EVENTO_ABRIR_JARVIS } from '@/features/jarvis/eventos'
import { TODOS_ITENS } from '@/features/navegacao/itens'
import { aplicarTema, gravarCookieTema } from '@/features/tema/tema'
import { salvarTema } from '@/features/perfil/acoes'
import { buscarClientesRapido } from '@/features/clientes/acoes'
import { buscarApolicesRapido } from '@/features/apolices/acoes'
import { mascaraCpfCnpj } from '@/lib/br/mascaras'

/*
 * Busca global (Ctrl+K / ⌘K). Por enquanto navega pelas telas e faz ações rápidas.
 * Cada módulo novo registra aqui o que pode ser buscado (clientes por nome/CPF/placa no
 * Módulo 4, apólices por número no Módulo 6...), consultando o servidor com a sessão do usuário.
 */

const classeItem =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm text-foreground aria-selected:bg-muted data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground'

export function BotaoBusca() {
  const [aberto, setAberto] = useState(false)
  const [termo, setTermo] = useState('')
  const [clientes, setClientes] = useState<Awaited<ReturnType<typeof buscarClientesRapido>>>([])
  const [apolices, setApolices] = useState<Awaited<ReturnType<typeof buscarApolicesRapido>>>([])
  const [buscando, iniciar] = useTransition()
  const router = useRouter()

  // Clientes (nome, CPF/CNPJ, telefone, e-mail, placa) e apólices (nº, proposta, placa), no servidor.
  useEffect(() => {
    if (termo.trim().length < 2) return
    const t = setTimeout(
      () =>
        iniciar(async () => {
          const [c, a] = await Promise.all([
            buscarClientesRapido(termo),
            buscarApolicesRapido(termo),
          ])
          setClientes(c)
          setApolices(a)
        }),
      250,
    )
    return () => clearTimeout(t)
  }, [termo])

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setAberto((a) => !a)
      }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [])

  function ir(href: string) {
    setAberto(false)
    router.push(href)
  }

  function trocarTema(tema: 'claro' | 'escuro') {
    setAberto(false)
    gravarCookieTema(tema)
    aplicarTema(tema)
    void salvarTema(tema)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="border-border bg-card text-muted-foreground hover:text-foreground focus-visible:ring-azul-violeta flex min-h-11 w-full max-w-md items-center gap-3 rounded-full border px-4 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate text-left">Buscar…</span>
        <kbd className="border-border bg-background hidden rounded-md border px-1.5 py-0.5 font-sans text-[11px] sm:inline">
          Ctrl K
        </kbd>
      </button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent
          className="top-[12%] translate-y-0 overflow-hidden p-0 sm:max-w-xl"
          semFechar
        >
          <DialogTitle className="sr-only">Busca global</DialogTitle>
          <Command label="Busca global" className="flex flex-col">
            <div className="border-border flex items-center gap-3 border-b px-4">
              <Search className="text-muted-foreground size-4" aria-hidden />
              <Command.Input
                autoFocus
                value={termo}
                onValueChange={setTermo}
                placeholder="Buscar clientes (nome, CPF/CNPJ, placa…), telas e ações"
                className="placeholder:text-muted-foreground min-h-14 flex-1 bg-transparent text-base outline-none md:text-sm"
              />
            </div>
            <Command.List className="max-h-[60dvh] overflow-y-auto p-2">
              <Command.Empty className="text-muted-foreground px-3 py-8 text-center text-sm">
                Nada encontrado.
              </Command.Empty>
              {termo.trim().length >= 2 && (
                <Command.Item
                  value={`jarvis ${termo}`}
                  forceMount
                  onSelect={() => {
                    setAberto(false)
                    window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_JARVIS, { detail: termo }))
                  }}
                  className={classeItem}
                >
                  <Bot aria-hidden />
                  <span className="flex-1 truncate">
                    Perguntar ao Jarvis: <span className="font-medium">{termo}</span>
                  </span>
                  <span className="text-muted-foreground text-xs">Ctrl+J</span>
                </Command.Item>
              )}
              {termo.trim().length >= 2 && (clientes.length > 0 || buscando) && (
                <Command.Group
                  heading="Clientes"
                  className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs"
                >
                  {buscando && clientes.length === 0 && (
                    <Command.Loading>
                      <div className="text-muted-foreground flex items-center gap-2 px-3 py-2 text-sm">
                        <Loader2 className="size-4 animate-spin" aria-hidden /> Buscando…
                      </div>
                    </Command.Loading>
                  )}
                  {clientes.map((c) => (
                    <Command.Item
                      key={c.id}
                      value={`cliente ${c.id} ${termo}`}
                      onSelect={() => ir(`/clientes/${c.id}`)}
                      className={classeItem}
                    >
                      {c.tipo === 'pj' ? <Building2 aria-hidden /> : <UserRound aria-hidden />}
                      <span className="flex-1 truncate">{c.nome}</span>
                      <span className="text-muted-foreground text-xs">
                        {c.documento ? mascaraCpfCnpj(c.documento) : (c.cidade ?? '')}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {termo.trim().length >= 2 && apolices.length > 0 && (
                <Command.Group
                  heading="Apólices"
                  className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs"
                >
                  {apolices.map((a) => (
                    <Command.Item
                      key={a.id}
                      value={`apolice ${a.id} ${termo}`}
                      onSelect={() => ir(`/apolices/${a.id}`)}
                      className={classeItem}
                    >
                      <FileText aria-hidden />
                      <span className="flex-1 truncate">
                        {a.numero} · {a.cliente}
                      </span>
                      <span className="text-muted-foreground text-xs">{a.ramo}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group
                heading="Ir para"
                className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs"
              >
                {TODOS_ITENS.map((item) => {
                  const Icone = item.icone
                  return (
                    <Command.Item
                      key={item.href}
                      value={[item.rotulo, ...(item.palavras ?? [])].join(' ')}
                      disabled={!!item.emBreveModulo}
                      onSelect={() => ir(item.href)}
                      className={classeItem}
                    >
                      <Icone aria-hidden />
                      <span className="flex-1">{item.rotulo}</span>
                      {item.emBreveModulo && (
                        <span className="text-muted-foreground text-xs">
                          Módulo {item.emBreveModulo}
                        </span>
                      )}
                    </Command.Item>
                  )
                })}
              </Command.Group>
              <Command.Group
                heading="Ações"
                className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs"
              >
                <Command.Item
                  value="meu perfil nome"
                  onSelect={() => ir('/perfil')}
                  className={classeItem}
                >
                  <UserRound aria-hidden /> Meu perfil
                </Command.Item>
                <Command.Item
                  value="tema claro"
                  onSelect={() => trocarTema('claro')}
                  className={classeItem}
                >
                  <Sun aria-hidden /> Tema claro
                </Command.Item>
                <Command.Item
                  value="tema escuro"
                  onSelect={() => trocarTema('escuro')}
                  className={classeItem}
                >
                  <Moon aria-hidden /> Tema escuro
                </Command.Item>
                <Command.Item
                  value="instalar app celular"
                  onSelect={() => ir('/instalar')}
                  className={classeItem}
                >
                  <Download aria-hidden /> Instalar o app
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  )
}
