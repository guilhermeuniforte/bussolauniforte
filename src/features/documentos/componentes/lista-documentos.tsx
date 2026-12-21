'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Copy,
  Download,
  Eye,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  History,
  Link2,
  Loader2,
  MoreVertical,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { MASCARAS } from '@/lib/br/mascaras'
import { formatarData, formatarDataHora } from '@/lib/formatadores'
import {
  ACEITOS,
  ESPACO_ESGOTADO,
  LIMITE_ARQUIVO,
  arquivoAceito,
  caminhoDocumento,
  podeVisualizar,
  tamanhoLegivel,
  tipoMime,
  type ValidadeLink,
} from '@/lib/storage'
import { calcularHash, enviarArquivo, reduzirImagem } from '@/lib/storage/navegador'
import {
  editarDocumento,
  excluirDefinitivo,
  gerarLinkCliente,
  listarVersoes,
  moverParaLixeira,
  proximaVersao,
  registrarEnvio,
  restaurarDocumento,
  urlDocumento,
  verificarArquivo,
} from '../acoes'
import { situacaoValidade } from '../esquemas'
import type { OpcaoTipo } from './envio-documentos'

export type LinhaDocumento = {
  id: string
  cliente_id: string
  cliente_nome: string
  tipo_id: string
  tipo_nome: string
  nome: string
  validade: string | null
  versao_atual: number
  excluido_em: string | null
  criado_em: string
  enviado_por: string | null
  versao_id: string | null
  mime: string | null
  tamanho: number | null
  nome_arquivo: string | null
}

function Icone({ mime }: { mime: string | null }) {
  const C = !mime
    ? File
    : mime === 'application/pdf'
      ? FileText
      : mime.startsWith('image/')
        ? FileImage
        : /sheet|excel/.test(mime)
          ? FileSpreadsheet
          : File
  return <C className="size-5" aria-hidden />
}

function SeloValidade({ validade }: { validade: string | null }) {
  const s = situacaoValidade(validade)
  if (!s || !validade) return null
  const texto = `${s === 'vencido' ? 'Venceu' : 'Vence'} ${formatarData(validade)}`
  return (
    <Badge tom={s === 'vencido' ? 'erro' : s === 'vencendo' ? 'atencao' : 'neutro'}>{texto}</Badge>
  )
}

/** Abre o arquivo: PDF e imagem dentro do sistema; o resto é baixado. */
function Visualizador({
  versaoId,
  mime,
  titulo,
  aoFechar,
}: {
  versaoId: string
  mime: string | null
  titulo: string
  aoFechar: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    void urlDocumento(versaoId).then((r) => {
      if (!vivo) return
      if ('url' in r && r.url) setUrl(r.url)
      else setErro(r.erro ?? 'Não foi possível abrir.')
    })
    return () => {
      vivo = false
    }
  }, [versaoId])
  return (
    <Dialog open onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="flex h-[90dvh] flex-col gap-3 sm:max-w-5xl">
        <DialogTitle className="pr-8">{titulo}</DialogTitle>
        <DialogDescription className="sr-only">Visualização do documento</DialogDescription>
        <div className="bg-muted flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl">
          {erro ? (
            <Alert tom="erro">{erro}</Alert>
          ) : !url ? (
            <Loader2
              className="text-muted-foreground size-6 animate-spin"
              aria-label="Carregando"
            />
          ) : mime?.startsWith('image/') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={titulo} className="max-h-full max-w-full object-contain" />
          ) : (
            <iframe src={url} title={titulo} className="h-full w-full border-0" />
          )}
        </div>
        <p className="text-muted-foreground text-xs">
          O endereço deste arquivo vale por 10 minutos.
        </p>
      </DialogContent>
    </Dialog>
  )
}

async function baixar(versaoId: string) {
  const r = await urlDocumento(versaoId, true)
  if ('url' in r && r.url) window.location.href = r.url
  else toast.error(r.erro ?? 'Não foi possível baixar.')
}

function JanelaVersoes({
  doc,
  aoFechar,
  aoVer,
}: {
  doc: LinhaDocumento
  aoFechar: () => void
  aoVer: (id: string, mime: string) => void
}) {
  const [versoes, setVersoes] = useState<Awaited<ReturnType<typeof listarVersoes>> | null>(null)
  useEffect(() => {
    void listarVersoes(doc.id).then(setVersoes)
  }, [doc.id])
  return (
    <Dialog open onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Versões de “{doc.nome}”</DialogTitle>
        <DialogDescription className="mt-1">
          A versão mais nova é a que aparece na lista.
        </DialogDescription>
        <ul className="divide-border mt-4 divide-y">
          {!versoes && (
            <Loader2 className="mx-auto my-6 size-5 animate-spin" aria-label="Carregando" />
          )}
          {versoes?.map((v) => (
            <li key={v.id} className="flex items-center gap-3 py-2 text-sm">
              <Badge tom={v.versao === doc.versao_atual ? 'destaque' : 'neutro'}>v{v.versao}</Badge>
              <div className="min-w-0 flex-1">
                <p className="truncate">{v.nomeArquivo}</p>
                <p className="text-muted-foreground text-xs">
                  {formatarDataHora(v.criadoEm)} · {v.enviadoPor ?? '—'} ·{' '}
                  {tamanhoLegivel(v.tamanho)}
                </p>
              </div>
              {podeVisualizar(v.mime) && (
                <Button
                  size="sm"
                  variant="fantasma"
                  aria-label={`Ver versão ${v.versao}`}
                  onClick={() => aoVer(v.id, v.mime)}
                >
                  <Eye aria-hidden />
                </Button>
              )}
              <Button
                size="sm"
                variant="fantasma"
                aria-label={`Baixar versão ${v.versao}`}
                onClick={() => void baixar(v.id)}
              >
                <Download aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

function JanelaLink({ doc, aoFechar }: { doc: LinhaDocumento; aoFechar: () => void }) {
  const [validade, setValidade] = useState<ValidadeLink>('24h')
  const [link, setLink] = useState<{ url: string; expiraEm: string } | null>(null)
  const [pendente, iniciar] = useTransition()
  function gerar() {
    if (!doc.versao_id) return
    iniciar(async () => {
      const r = await gerarLinkCliente(doc.versao_id!, validade)
      if ('url' in r && r.url) setLink({ url: r.url, expiraEm: r.expiraEm! })
      else toast.error(r.erro ?? 'Não foi possível gerar o link.')
    })
  }
  return (
    <Dialog open onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Link para o cliente</DialogTitle>
        <DialogDescription className="mt-1">
          Quem tiver o link baixa “{doc.nome}” até ele expirar. A geração fica registrada.
        </DialogDescription>
        <div className="mt-4 space-y-4">
          <div className="flex gap-2">
            {(['1h', '24h', '7d'] as const).map((v) => (
              <Button
                key={v}
                type="button"
                size="sm"
                variant={validade === v ? 'default' : 'contorno'}
                onClick={() => setValidade(v)}
              >
                {v === '1h' ? '1 hora' : v === '24h' ? '24 horas' : '7 dias'}
              </Button>
            ))}
          </div>
          {link ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  readOnly
                  value={link.url}
                  className="border-border bg-muted rounded-campo min-h-11 flex-1 truncate border px-3 text-xs"
                  aria-label="Link"
                />
                <Button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(link.url)
                    toast.success('Link copiado.')
                  }}
                >
                  <Copy aria-hidden /> Copiar
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">
                Vale até {formatarDataHora(link.expiraEm)}.
              </p>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Segue o documento "${doc.nome}": ${link.url}`)}`}
                target="_blank"
                rel="noreferrer"
                className="text-azul-violeta text-sm hover:underline"
              >
                Enviar pelo WhatsApp
              </a>
            </div>
          ) : (
            <Button type="button" onClick={gerar} disabled={pendente || !doc.versao_id}>
              {pendente ? <Loader2 className="animate-spin" aria-hidden /> : <Link2 aria-hidden />}{' '}
              Gerar link
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function JanelaEditar({
  doc,
  tipos,
  aoFechar,
}: {
  doc: LinhaDocumento
  tipos: OpcaoTipo[]
  aoFechar: () => void
}) {
  const router = useRouter()
  const [estado, enviar, enviando] = useActionState(
    editarDocumento.bind(null, doc.id, doc.cliente_id),
    {} as { ok?: boolean; erro?: string; campos?: Record<string, string> },
  )
  const [validade, setValidade] = useState(doc.validade ? formatarData(doc.validade) : '')
  const tratado = useRef<unknown>(null)
  useEffect(() => {
    if (estado.ok && tratado.current !== estado) {
      tratado.current = estado
      toast.success('Documento atualizado.')
      router.refresh()
      aoFechar()
    }
  }, [estado, aoFechar, router])
  return (
    <Dialog open onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Editar documento</DialogTitle>
        <form action={enviar} className="mt-4 space-y-4">
          {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
          <Campo nome="nome" rotulo="Nome" defaultValue={doc.nome} erro={estado.campos?.nome} />
          <CampoSelecao
            nome="tipo_id"
            rotulo="Tipo"
            defaultValue={doc.tipo_id}
            erro={estado.campos?.tipo_id}
          >
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="validade"
            rotulo="Validade (opcional)"
            placeholder="dd/mm/aaaa"
            inputMode="numeric"
            value={validade}
            onChange={(e) => setValidade(MASCARAS.data(e.target.value))}
            erro={estado.campos?.validade}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={enviando}>
              {enviando ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Envia uma nova versão do mesmo documento. */
function useNovaVersao() {
  const router = useRouter()
  const entrada = useRef<HTMLInputElement>(null)
  const alvo = useRef<LinhaDocumento | null>(null)
  const [enviando, setEnviando] = useState<string | null>(null)

  async function aoEscolher(arquivo: File) {
    const doc = alvo.current
    if (!doc) return
    if (!arquivoAceito(arquivo.name, arquivo.type)) return void toast.error('Formato não aceito.')
    setEnviando(doc.id)
    try {
      const blob = await reduzirImagem(arquivo)
      if (blob.size > LIMITE_ARQUIVO) return void toast.error('Arquivo acima de 20 MB.')
      const hash = await calcularHash(arquivo)
      const repetido = await verificarArquivo(hash)
      if (
        repetido &&
        !window.confirm(
          `Este arquivo já existe como “${repetido.nome}” (${repetido.clienteNome}). Enviar mesmo assim?`,
        )
      )
        return
      const prox = await proximaVersao(doc.id)
      if (!prox) return void toast.error('Documento não encontrado.')
      const nomeArquivo =
        blob === arquivo ? arquivo.name : arquivo.name.replace(/\.[a-z0-9]+$/i, '.jpg')
      const mime = blob === arquivo ? tipoMime(arquivo.name, arquivo.type) : 'image/jpeg'
      const envio = await enviarArquivo(
        caminhoDocumento(doc.cliente_id, doc.id, prox.versao, nomeArquivo),
        blob,
        mime,
      )
      const caminho = envio.caminho
      if (envio.erro)
        return void toast.error(
          envio.erro === ESPACO_ESGOTADO ? ESPACO_ESGOTADO : 'Falha no envio. Tente de novo.',
        )
      const r = await registrarEnvio({
        documentoId: doc.id,
        clienteId: doc.cliente_id,
        tipoId: doc.tipo_id,
        nome: doc.nome,
        validade: null,
        caminho,
        nomeArquivo,
        tamanho: blob.size,
        mime,
        hash,
        novaVersao: true,
      })
      if (r.erro) return void toast.error(r.erro)
      toast.success(`Versão ${r.versao} enviada.`)
      router.refresh()
    } finally {
      setEnviando(null)
    }
  }

  const campo = (
    <input
      ref={entrada}
      type="file"
      accept={ACEITOS}
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void aoEscolher(f)
      }}
    />
  )
  return {
    campo,
    enviando,
    escolher: (doc: LinhaDocumento) => {
      alvo.current = doc
      entrada.current?.click()
    },
  }
}

export function ListaDocumentos({
  documentos,
  tipos,
  ehAdmin,
  mostrarCliente = false,
  vazio,
}: {
  documentos: LinhaDocumento[]
  tipos: OpcaoTipo[]
  ehAdmin: boolean
  mostrarCliente?: boolean
  vazio?: { titulo: string; descricao?: string }
}) {
  const router = useRouter()
  const [ver, setVer] = useState<{ id: string; mime: string | null; titulo: string } | null>(null)
  const [janela, setJanela] = useState<{
    tipo: 'versoes' | 'link' | 'editar'
    doc: LinhaDocumento
  } | null>(null)
  const novaVersao = useNovaVersao()

  async function acao(fn: () => Promise<{ ok?: boolean; erro?: string }>, ok: string) {
    const r = await fn()
    if (r.erro) toast.error(r.erro)
    else {
      toast.success(ok)
      router.refresh()
    }
  }

  if (documentos.length === 0) {
    return (
      <EstadoVazio
        icone={FileText}
        titulo={vazio?.titulo ?? 'Nenhum documento'}
        descricao={vazio?.descricao}
      />
    )
  }

  return (
    <>
      {novaVersao.campo}
      <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
        {documentos.map((d) => {
          const naLixeira = !!d.excluido_em
          return (
            <li key={d.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
              <button
                type="button"
                className="bg-background text-estrutura flex size-10 shrink-0 items-center justify-center rounded-full disabled:opacity-60"
                aria-label={`Abrir ${d.nome}`}
                disabled={!d.versao_id || naLixeira}
                onClick={() =>
                  d.versao_id &&
                  (podeVisualizar(d.mime)
                    ? setVer({ id: d.versao_id, mime: d.mime, titulo: d.nome })
                    : void baixar(d.versao_id))
                }
              >
                {novaVersao.enviando === d.id ? (
                  <Loader2 className="size-5 animate-spin" aria-hidden />
                ) : (
                  <Icone mime={d.mime} />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{d.nome}</p>
                <p className="text-muted-foreground truncate text-xs">
                  {[
                    d.tipo_nome,
                    mostrarCliente ? d.cliente_nome : null,
                    d.versao_atual > 1 ? `v${d.versao_atual}` : null,
                    d.tamanho ? tamanhoLegivel(d.tamanho) : null,
                    formatarData(d.criado_em),
                    d.enviado_por,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {mostrarCliente && (
                  <Link
                    href={`/clientes/${d.cliente_id}?aba=documentos`}
                    className="text-azul-violeta text-xs hover:underline sm:hidden"
                  >
                    {d.cliente_nome}
                  </Link>
                )}
              </div>
              <div className="hidden sm:block">
                {naLixeira ? (
                  <Badge tom="neutro">Na lixeira desde {formatarData(d.excluido_em!)}</Badge>
                ) : (
                  <SeloValidade validade={d.validade} />
                )}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="fantasma" aria-label={`Ações de ${d.nome}`}>
                    <MoreVertical aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {naLixeira ? (
                    <>
                      <DropdownMenuItem
                        onSelect={() =>
                          void acao(
                            () => restaurarDocumento(d.id, d.cliente_id),
                            'Documento restaurado.',
                          )
                        }
                      >
                        <RotateCcw aria-hidden /> Restaurar
                      </DropdownMenuItem>
                      {ehAdmin && (
                        <ConfirmarAcao
                          gatilho={
                            <DropdownMenuItem
                              onSelect={(e) => e.preventDefault()}
                              className="text-status-erro"
                            >
                              <Trash2 aria-hidden /> Excluir de vez
                            </DropdownMenuItem>
                          }
                          titulo={`Excluir “${d.nome}” de vez?`}
                          descricao="Apaga o registro e todos os arquivos (todas as versões). Não dá para desfazer."
                          textoConfirmar="Excluir de vez"
                          aoConfirmar={() =>
                            acao(
                              () => excluirDefinitivo(d.id, d.cliente_id),
                              'Documento excluído de vez.',
                            )
                          }
                        />
                      )}
                    </>
                  ) : (
                    <>
                      {d.versao_id && podeVisualizar(d.mime) && (
                        <DropdownMenuItem
                          onSelect={() =>
                            setVer({ id: d.versao_id!, mime: d.mime, titulo: d.nome })
                          }
                        >
                          <Eye aria-hidden /> Ver
                        </DropdownMenuItem>
                      )}
                      {d.versao_id && (
                        <DropdownMenuItem onSelect={() => void baixar(d.versao_id!)}>
                          <Download aria-hidden /> Baixar
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={() => setJanela({ tipo: 'link', doc: d })}>
                        <Link2 aria-hidden /> Link para o cliente
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => novaVersao.escolher(d)}>
                        <Upload aria-hidden /> Nova versão
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setJanela({ tipo: 'versoes', doc: d })}>
                        <History aria-hidden /> Versões ({d.versao_atual})
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setJanela({ tipo: 'editar', doc: d })}>
                        <Pencil aria-hidden /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-status-erro"
                        onSelect={() =>
                          void acao(
                            () => moverParaLixeira(d.id, d.cliente_id),
                            'Movido para a lixeira (fica 30 dias).',
                          )
                        }
                      >
                        <Trash2 aria-hidden /> Mover para a lixeira
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          )
        })}
      </ul>
      {ver && (
        <Visualizador
          versaoId={ver.id}
          mime={ver.mime}
          titulo={ver.titulo}
          aoFechar={() => setVer(null)}
        />
      )}
      {janela?.tipo === 'versoes' && (
        <JanelaVersoes
          doc={janela.doc}
          aoFechar={() => setJanela(null)}
          aoVer={(id, mime) => setVer({ id, mime, titulo: janela.doc.nome })}
        />
      )}
      {janela?.tipo === 'link' && <JanelaLink doc={janela.doc} aoFechar={() => setJanela(null)} />}
      {janela?.tipo === 'editar' && (
        <JanelaEditar doc={janela.doc} tipos={tipos} aoFechar={() => setJanela(null)} />
      )}
    </>
  )
}
