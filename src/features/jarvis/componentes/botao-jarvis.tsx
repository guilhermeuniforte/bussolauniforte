'use client'

import { useEffect, useState } from 'react'
import { Bot } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { EVENTO_ABRIR_JARVIS } from '../eventos'
import { PainelJarvis } from './painel-jarvis'

/** Botão do Jarvis no cabeçalho (atalho Ctrl+J / ⌘J). */
export function BotaoJarvis({ classeBotao }: { classeBotao: string }) {
  const [aberto, setAberto] = useState(false)
  const [frase, setFrase] = useState<string | undefined>()
  const [sessao, setSessao] = useState(0)

  useEffect(() => {
    const teclado = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        setFrase(undefined)
        setAberto((a) => !a)
      }
    }
    const abrir = (e: Event) => {
      setFrase((e as CustomEvent<string | undefined>).detail)
      setSessao((n) => n + 1)
      setAberto(true)
    }
    window.addEventListener('keydown', teclado)
    window.addEventListener(EVENTO_ABRIR_JARVIS, abrir)
    return () => {
      window.removeEventListener('keydown', teclado)
      window.removeEventListener(EVENTO_ABRIR_JARVIS, abrir)
    }
  }, [])

  return (
    <>
      <button
        type="button"
        className={classeBotao}
        onClick={() => {
          setFrase(undefined)
          setAberto(true)
        }}
        aria-label="Jarvis, o assistente (Ctrl+J)"
        title="Jarvis (Ctrl+J)"
      >
        <Bot className="size-5" aria-hidden />
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="flex h-[min(90dvh,44rem)] flex-col sm:max-w-xl">
          <DialogTitle className="flex items-center gap-2">
            <Bot className="size-5" aria-hidden /> Jarvis
          </DialogTitle>
          {aberto && (
            <PainelJarvis key={sessao} fraseInicial={frase} aoNavegar={() => setAberto(false)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
