'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Bot,
  Check,
  Download,
  ExternalLink,
  FileText,
  Share2,
  GraduationCap,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { formatarData } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { urlDocumento } from '@/features/documentos/acoes'
import { confirmarCompromisso, confirmarTarefa, perguntarJarvis, type Resposta } from '../acoes'
import { historicoDasTrocas } from '../historico'

/** `frase` vai para o Jarvis; `exibir` é o que aparece no balão (botões de escolha). */
type Troca = { id: number; frase: string; exibir?: string; resposta: Resposta | null }

type ArquivoResposta = Extract<Resposta, { tipo: 'arquivos' }>['arquivos'][number]

const MIME_POR_EXTENSAO: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  xml: 'application/xml',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

/**
 * Um arquivo que o Jarvis encontrou (Módulo 48): abrir, baixar ou compartilhar (no celular,
 * Compartilhar abre o WhatsApp e os outros apps). O link vale 10 minutos e o acesso fica na
 * auditoria. O arquivo é baixado ao aparecer, para o Compartilhar funcionar no toque.
 */
function Arquivo({ a }: { a: ArquivoResposta }) {
  const [url, setUrl] = useState<string | null>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [podeCompartilhar, setPodeCompartilhar] = useState(false)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const r = await urlDocumento(a.versaoId)
      if (!vivo) return
      if (!('url' in r) || !r.url) {
        setErro(('erro' in r && r.erro) || 'Não foi possível abrir o arquivo.')
        return
      }
      setUrl(r.url)
      try {
        const resp = await fetch(r.url)
        if (!resp.ok) return
        const blob = await resp.blob()
        const ext = a.nome.split('.').pop()?.toLowerCase() ?? ''
        const tipo =
          blob.type && blob.type !== 'application/octet-stream'
            ? blob.type
            : (MIME_POR_EXTENSAO[ext] ?? 'application/octet-stream')
        const f = new File([blob], a.nome, { type: tipo })
        if (!vivo) return
        setArquivo(f)
        setPodeCompartilhar(
          typeof navigator !== 'undefined' &&
            typeof navigator.share === 'function' &&
            (navigator.canShare?.({ files: [f] }) ?? false),
        )
      } catch {
        // Sem o arquivo em mãos, Abrir e Baixar continuam funcionando pelo link.
      }
    })()
    return () => {
      vivo = false
    }
  }, [a.versaoId, a.nome])

  function baixar() {
    if (arquivo) {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(arquivo)
      link.download = a.nome
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
      return
    }
    urlDocumento(a.versaoId, true).then((r) => {
      if ('url' in r && r.url) window.location.href = r.url
      else toast.error('Não foi possível baixar o arquivo.')
    })
  }

  async function compartilhar() {
    if (!arquivo) return
    try {
      await navigator.share({ files: [arquivo], title: a.nome })
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast.error('Não foi possível compartilhar.')
    }
  }

  return (
    <li className="space-y-2 px-3 py-2">
      <div className="flex items-center gap-3 text-sm">
        <FileText className="text-estrutura size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{a.nome}</span>
          <span className="text-muted-foreground block truncate text-xs">{a.detalhe}</span>
        </span>
      </div>
      {erro ? (
        <p className="text-status-atencao text-xs">{erro}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="contorno"
            disabled={!url}
            onClick={() => url && window.open(url, '_blank', 'noopener')}
          >
            {url ? <ExternalLink aria-hidden /> : <Loader2 className="animate-spin" aria-hidden />}
            Abrir
          </Button>
          <Button type="button" size="sm" variant="contorno" disabled={!url} onClick={baixar}>
            <Download aria-hidden /> Baixar
          </Button>
          {podeCompartilhar && (
            <Button type="button" size="sm" onClick={compartilhar}>
              <Share2 aria-hidden /> Compartilhar
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

// Reconhecimento de voz do próprio navegador (grátis; Chrome/Edge/Safari). Sem ele, só texto.
type Reconhecimento = {
  lang: string
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
}
function criarReconhecimento(): Reconhecimento | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as Record<string, (new () => Reconhecimento) | undefined>
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return C ? new C() : null
}

function Lista({
  r,
  aoIr,
}: {
  r: Extract<Resposta, { tipo: 'lista' | 'texto' }>
  aoIr: () => void
}) {
  const itens = r.itens ?? []
  return (
    <div className="space-y-2">
      {r.texto && <p className="text-sm whitespace-pre-line">{r.texto}</p>}
      {r.tipo === 'texto' && r.ia && (
        <p className="text-muted-foreground flex items-center gap-1 text-xs">
          <Sparkles className="size-3" aria-hidden /> Respondido com IA, consultando o sistema
        </p>
      )}
      {r.tipo === 'lista' && itens.length === 0 && (
        <p className="text-muted-foreground text-sm">{r.vazio}</p>
      )}
      {itens.length > 0 && (
        <ul className="divide-border border-border bg-background divide-y rounded-xl border">
          {itens.map((it, n) => {
            const conteudo = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{it.titulo}</span>
                  {it.detalhe && (
                    <span className="text-muted-foreground block truncate text-xs">
                      {it.detalhe}
                    </span>
                  )}
                </span>
                {it.selo && <Badge tom={it.selo.tom}>{it.selo.texto}</Badge>}
              </>
            )
            return (
              <li key={n}>
                {it.href ? (
                  <Link
                    href={it.href}
                    onClick={aoIr}
                    className="hover:bg-muted flex items-center gap-3 px-3 py-2 text-sm"
                  >
                    {conteudo}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 px-3 py-2 text-sm">{conteudo}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {r.verTudo && (
        <Link
          href={r.verTudo}
          onClick={aoIr}
          className="text-estrutura inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline"
        >
          Ver tudo <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      )}
    </div>
  )
}

function ConfirmarTarefa({
  dados,
  aoConcluir,
}: {
  dados: { titulo: string; prazo: string | null; hora: string | null }
  aoConcluir: (href?: string) => void
}) {
  const [erro, setErro] = useState<{ geral?: string; campos?: Record<string, string> }>({})
  const [feito, setFeito] = useState(false)
  const [pendente, iniciar] = useTransition()
  if (feito)
    return (
      <p className="text-status-ok flex items-center gap-1 text-sm">
        <Check className="size-4" aria-hidden /> Tarefa criada.
      </p>
    )
  return (
    <form
      className="border-border bg-background space-y-3 rounded-xl border p-3"
      action={(fd) =>
        iniciar(async () => {
          const r = await confirmarTarefa(fd)
          if (r.ok) {
            setFeito(true)
            toast.success('Tarefa criada.')
            aoConcluir()
          } else setErro({ geral: r.erro, campos: r.campos })
        })
      }
    >
      <div className="space-y-1.5">
        <Label htmlFor="jarvis-titulo">Tarefa</Label>
        <Input
          id="jarvis-titulo"
          name="titulo"
          defaultValue={dados.titulo}
          aria-invalid={erro.campos?.titulo ? true : undefined}
        />
        {erro.campos?.titulo && <p className="text-status-erro text-xs">{erro.campos.titulo}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <CampoMascara
          nome="prazo"
          rotulo="Prazo"
          mascara="data"
          valorInicial={dados.prazo ? formatarData(dados.prazo) : ''}
          erro={erro.campos?.prazo}
        />
        <div className="space-y-1.5">
          <Label htmlFor="jarvis-hora">Hora</Label>
          <Input id="jarvis-hora" name="hora" type="time" defaultValue={dados.hora ?? ''} />
        </div>
      </div>
      {erro.geral && <p className="text-status-erro text-xs">{erro.geral}</p>}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={pendente}>
          {pendente ? 'Criando…' : 'Criar tarefa'}
        </Button>
      </div>
    </form>
  )
}

function ConfirmarCompromisso({
  dados,
  aoConcluir,
}: {
  dados: { titulo: string; tipo: string; data: string | null; hora: string | null }
  aoConcluir: (href?: string) => void
}) {
  const [erro, setErro] = useState<{ geral?: string; campos?: Record<string, string> }>({})
  const [feito, setFeito] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()
  if (feito)
    return (
      <p className="text-status-ok flex items-center gap-1 text-sm">
        <Check className="size-4" aria-hidden /> Marcado.{' '}
        <Link href={feito} className="text-estrutura underline">
          Abrir
        </Link>
      </p>
    )
  return (
    <form
      className="border-border bg-background space-y-3 rounded-xl border p-3"
      action={(fd) =>
        iniciar(async () => {
          const r = await confirmarCompromisso(fd)
          if (r.ok) {
            setFeito(r.href ?? '/agenda')
            toast.success('Compromisso marcado.')
            aoConcluir()
          } else setErro({ geral: r.erro, campos: r.campos })
        })
      }
    >
      <input type="hidden" name="tipo" value={dados.tipo} />
      <div className="space-y-1.5">
        <Label htmlFor="jarvis-ctitulo">Compromisso</Label>
        <Input
          id="jarvis-ctitulo"
          name="titulo"
          defaultValue={dados.titulo}
          aria-invalid={erro.campos?.titulo ? true : undefined}
        />
        {erro.campos?.titulo && <p className="text-status-erro text-xs">{erro.campos.titulo}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <CampoMascara
          nome="data"
          rotulo="Data"
          mascara="data"
          valorInicial={dados.data ? formatarData(dados.data) : ''}
          erro={erro.campos?.data}
        />
        <div className="space-y-1.5">
          <Label htmlFor="jarvis-chora">Hora (vazio = dia todo)</Label>
          <Input id="jarvis-chora" name="hora" type="time" defaultValue={dados.hora ?? ''} />
          {erro.campos?.hora_inicio && (
            <p className="text-status-erro text-xs">{erro.campos.hora_inicio}</p>
          )}
        </div>
      </div>
      {erro.geral && <p className="text-status-erro text-xs">{erro.geral}</p>}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={pendente}>
          {pendente ? 'Marcando…' : 'Marcar na agenda'}
        </Button>
      </div>
    </form>
  )
}

/** Conversa com o Jarvis (modo gratuito: comandos em português, sem IA). */
export function PainelJarvis({
  fraseInicial,
  aoNavegar,
}: {
  fraseInicial?: string
  aoNavegar?: () => void
}) {
  const router = useRouter()
  const [trocas, setTrocas] = useState<Troca[]>([])
  const [texto, setTexto] = useState('')
  const [ouvindo, setOuvindo] = useState(false)
  const [temVoz, setTemVoz] = useState(false)
  const [pendente, iniciar] = useTransition()
  const fim = useRef<HTMLDivElement>(null)
  const reconhecimento = useRef<Reconhecimento | null>(null)
  const contador = useRef(0)
  const inicial = useRef(fraseInicial)
  const trocasRef = useRef<Troca[]>([])
  useEffect(() => {
    trocasRef.current = trocas
  }, [trocas])

  function enviar(frase: string, exibir?: string) {
    const f = frase.trim()
    if (!f || pendente) return
    const id = ++contador.current
    setTrocas((t) => [...t.slice(-19), { id, frase: f, exibir, resposta: null }])
    setTexto('')
    iniciar(async () => {
      try {
        // Conversa com contexto: as últimas trocas vão junto (só ficam nesta tela).
        const r = await perguntarJarvis(
          f,
          historicoDasTrocas(trocasRef.current.map((x) => ({ ...x, frase: x.exibir ?? x.frase }))),
        )
        setTrocas((t) => t.map((x) => (x.id === id ? { ...x, resposta: r } : x)))
        if (r.tipo === 'navegar') {
          aoNavegar?.()
          router.push(r.href)
        }
      } catch {
        setTrocas((t) =>
          t.map((x) =>
            x.id === id
              ? {
                  ...x,
                  resposta: {
                    tipo: 'nao_entendi',
                    entendi: 'Algo deu errado. Tente de novo.',
                    sugestoes: [],
                  },
                }
              : x,
          ),
        )
      }
    })
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- detecção do navegador só existe no cliente
    setTemVoz(!!criarReconhecimento())
    if (inicial.current) {
      const f = inicial.current
      inicial.current = undefined
      enviar(f)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roda só ao abrir
  }, [])

  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [trocas])

  function falar() {
    if (ouvindo) {
      reconhecimento.current?.stop()
      return
    }
    const r = criarReconhecimento()
    if (!r) return
    r.lang = 'pt-BR'
    r.interimResults = false
    r.onresult = (e) => {
      const frase = Array.from(e.results)
        .map((x) => x[0]?.transcript ?? '')
        .join(' ')
      enviar(frase)
    }
    r.onend = () => setOuvindo(false)
    r.onerror = () => {
      setOuvindo(false)
      toast.error('Não consegui ouvir. Confira a permissão do microfone.')
    }
    reconhecimento.current = r
    setOuvindo(true)
    r.start()
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-1" aria-live="polite">
        {trocas.length === 0 && (
          <div className="space-y-3 py-2">
            <p className="text-muted-foreground text-sm">
              Escreva ou fale um comando. Alguns exemplos:
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                'Bom dia',
                'Renovações desta semana',
                'Minhas tarefas de hoje',
                'Criar tarefa ligar para o cliente amanhã às 10h',
              ].map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => enviar(e)}
                  className="border-border bg-card hover:bg-muted rounded-full border px-3 py-1.5 text-sm"
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
        )}
        {trocas.map((t) => (
          <div key={t.id} className="space-y-2">
            <p className="bg-muted ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm px-3 py-2 text-sm">
              {t.exibir ?? t.frase}
            </p>
            <div className="flex gap-2">
              <span className="bg-estrutura flex size-7 shrink-0 items-center justify-center rounded-full text-white">
                <Bot className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                {!t.resposta ? (
                  <Loader2
                    className="text-muted-foreground size-4 animate-spin"
                    aria-label="Pensando"
                  />
                ) : (
                  <>
                    <p className="text-estrutura text-sm font-semibold whitespace-pre-line">
                      {t.resposta.entendi}
                    </p>
                    {(t.resposta.tipo === 'lista' || t.resposta.tipo === 'texto') && (
                      <Lista r={t.resposta} aoIr={() => aoNavegar?.()} />
                    )}
                    {t.resposta.tipo === 'arquivos' && (
                      <div className="space-y-2">
                        {t.resposta.texto && <p className="text-sm">{t.resposta.texto}</p>}
                        <ul className="divide-border border-border bg-background divide-y rounded-xl border">
                          {t.resposta.arquivos.map((a) => (
                            <Arquivo key={a.versaoId} a={a} />
                          ))}
                        </ul>
                        <Link
                          href={t.resposta.arquivos[0]!.href}
                          onClick={() => aoNavegar?.()}
                          className="text-estrutura inline-flex items-center gap-1 text-xs underline"
                        >
                          Ver a apólice <ArrowRight className="size-3" aria-hidden />
                        </Link>
                      </div>
                    )}
                    {t.resposta.tipo === 'escolher' && (
                      <div className="space-y-2">
                        <p className="text-sm">{t.resposta.texto}</p>
                        <ul className="divide-border border-border bg-background divide-y rounded-xl border">
                          {t.resposta.opcoes.map((o) => (
                            <li key={o.comando}>
                              <button
                                type="button"
                                disabled={pendente}
                                onClick={() => enviar(o.comando, o.titulo)}
                                className="hover:bg-muted flex w-full items-center gap-3 px-3 py-2 text-left text-sm disabled:opacity-60"
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium">{o.titulo}</span>
                                  {o.detalhe && (
                                    <span className="text-muted-foreground block truncate text-xs">
                                      {o.detalhe}
                                    </span>
                                  )}
                                </span>
                                <ArrowRight className="text-muted-foreground size-4" aria-hidden />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {t.resposta.tipo === 'navegar' && (
                      <p className="text-muted-foreground text-sm">Abrindo…</p>
                    )}
                    {t.resposta.tipo === 'confirmar_tarefa' && (
                      <ConfirmarTarefa
                        dados={t.resposta.dados}
                        aoConcluir={() => router.refresh()}
                      />
                    )}
                    {t.resposta.tipo === 'confirmar_compromisso' && (
                      <ConfirmarCompromisso
                        dados={t.resposta.dados}
                        aoConcluir={() => router.refresh()}
                      />
                    )}
                    {(t.resposta.tipo === 'ajuda' || t.resposta.tipo === 'nao_entendi') && (
                      <div className="space-y-2">
                        {t.resposta.tipo === 'nao_entendi' && t.resposta.aviso && (
                          <p className="text-status-atencao text-sm">{t.resposta.aviso}</p>
                        )}
                        {t.resposta.tipo === 'nao_entendi' && (
                          <p className="text-sm">
                            Ainda não sei fazer isso. Tente um destes, ou{' '}
                            <Link
                              href="/jarvis/treinar"
                              onClick={() => aoNavegar?.()}
                              className="text-estrutura underline"
                            >
                              me ensine um atalho
                            </Link>
                            .
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {(t.resposta.tipo === 'ajuda'
                            ? t.resposta.exemplos
                            : t.resposta.sugestoes
                          ).map((e) => (
                            <button
                              key={e}
                              type="button"
                              onClick={() => enviar(e)}
                              className="border-border bg-card hover:bg-muted rounded-full border px-3 py-1.5 text-left text-sm"
                            >
                              {e}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
        <div ref={fim} />
      </div>
      <form
        className="border-border mt-3 flex items-center gap-2 border-t pt-3"
        onSubmit={(e) => {
          e.preventDefault()
          enviar(texto)
        }}
      >
        <Input
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={ouvindo ? 'Ouvindo…' : 'Ex.: renovações desta semana'}
          aria-label="Comando para o Jarvis"
          maxLength={300}
          className="flex-1"
        />
        {temVoz && (
          <Button
            type="button"
            variant={ouvindo ? 'default' : 'contorno'}
            onClick={falar}
            aria-label={ouvindo ? 'Parar de ouvir' : 'Falar o comando'}
            className={cn('size-11 shrink-0 px-0', ouvindo && 'animate-pulse')}
          >
            {ouvindo ? <MicOff aria-hidden /> : <Mic aria-hidden />}
          </Button>
        )}
        <Button
          type="submit"
          className="size-11 shrink-0 px-0"
          disabled={pendente || !texto.trim()}
          aria-label="Enviar"
        >
          <Send aria-hidden />
        </Button>
      </form>
      <p className="text-muted-foreground mt-2 flex items-center justify-between gap-2 text-xs">
        <span>Modo gratuito: comandos em português, sem IA.</span>
        <Link
          href="/jarvis/treinar"
          onClick={() => aoNavegar?.()}
          className="inline-flex items-center gap-1 hover:underline"
        >
          <GraduationCap className="size-3.5" aria-hidden /> Treinar o Jarvis
        </Link>
      </p>
    </div>
  )
}
