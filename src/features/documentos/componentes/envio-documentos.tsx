'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { MASCARAS } from '@/lib/br/mascaras'
import {
  ACEITOS,
  ESPACO_ESGOTADO,
  LIMITE_ARQUIVO,
  arquivoAceito,
  caminhoDocumento,
  tamanhoLegivel,
  tipoMime,
} from '@/lib/storage'
import { calcularHash, enviarArquivo, reduzirImagem } from '@/lib/storage/navegador'
import { cn } from '@/lib/utils'
import { registrarEnvio, verificarArquivo } from '../acoes'
import { nomeSugerido } from '../esquemas'

export type OpcaoTipo = { id: string; nome: string; tem_validade: boolean }

type Item = {
  chave: string
  arquivo: File
  nome: string
  tipoId: string
  validade: string
  estado: 'analisando' | 'pronto' | 'repetido' | 'enviando' | 'enviado' | 'erro'
  erro?: string
  hash?: string
  blob?: Blob
  repetido?: { clienteId: string; clienteNome: string; nome: string; naLixeira: boolean }
  enviarMesmoAssim?: boolean
}

/** Palpite do tipo pelo nome do arquivo (o usuário confere antes de enviar). */
function palpiteTipo(nome: string, tipos: OpcaoTipo[]) {
  const n = nome.toLowerCase()
  const achar = (t: string) => tipos.find((x) => x.nome.toLowerCase().startsWith(t))?.id
  if (/ap[oó]lice/.test(n)) return achar('apólice')
  if (/proposta/.test(n)) return achar('proposta')
  if (/endosso/.test(n)) return achar('endosso')
  if (/boleto/.test(n)) return achar('boleto')
  if (/\bcnh\b/.test(n)) return achar('cnh')
  if (/crlv|crv\b/.test(n)) return achar('crlv')
  if (/contrato.?social/.test(n)) return achar('contrato social')
  if (/cota[cç][aã]o/.test(n)) return achar('cotação')
  if (/vistoria|laudo/.test(n)) return achar('laudo')
  if (/nota.?fiscal|\bnf[e]?\b|danfe/.test(n)) return achar('nota fiscal')
  if (/averba/.test(n)) return achar('relatório de averbações')
  if (/procura[cç][aã]o/.test(n)) return achar('procuração')
  if (/cart[aã]o.?cnpj/.test(n)) return achar('cartão cnpj')
  return undefined
}

export function EnvioDocumentos({
  clienteId,
  tipos,
  apoliceId,
  cotacaoId,
  operacaoId,
  sinistroId,
}: {
  clienteId: string
  tipos: OpcaoTipo[]
  apoliceId?: string
  cotacaoId?: string
  operacaoId?: string
  sinistroId?: string
}) {
  const router = useRouter()
  const entrada = useRef<HTMLInputElement>(null)
  const [itens, setItens] = useState<Item[]>([])
  const [arrastando, setArrastando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const outro = tipos.find((t) => t.nome === 'Outro')?.id ?? tipos[0]?.id ?? ''

  const mudar = (chave: string, m: Partial<Item>) =>
    setItens((a) => a.map((i) => (i.chave === chave ? { ...i, ...m } : i)))

  async function analisar(item: Item) {
    try {
      const blob = await reduzirImagem(item.arquivo)
      if (blob.size > LIMITE_ARQUIVO)
        return mudar(item.chave, { estado: 'erro', erro: 'Arquivo acima de 20 MB.' })
      const hash = await calcularHash(item.arquivo)
      const repetido = await verificarArquivo(hash)
      mudar(item.chave, {
        blob,
        hash,
        estado: repetido ? 'repetido' : 'pronto',
        repetido: repetido ?? undefined,
      })
    } catch {
      mudar(item.chave, { estado: 'erro', erro: 'Não foi possível ler o arquivo.' })
    }
  }

  function adicionar(lista: FileList | File[]) {
    const novos: Item[] = []
    for (const arquivo of Array.from(lista)) {
      const base = {
        chave: crypto.randomUUID(),
        arquivo,
        nome: nomeSugerido(arquivo.name),
        validade: '',
      }
      if (!arquivoAceito(arquivo.name, arquivo.type)) {
        novos.push({
          ...base,
          tipoId: outro,
          estado: 'erro',
          erro: 'Formato não aceito (use PDF, imagem, Word ou Excel).',
        })
      } else if (arquivo.size > LIMITE_ARQUIVO && !/^image\//.test(arquivo.type)) {
        novos.push({ ...base, tipoId: outro, estado: 'erro', erro: 'Arquivo acima de 20 MB.' })
      } else {
        novos.push({
          ...base,
          tipoId: palpiteTipo(arquivo.name, tipos) ?? outro,
          estado: 'analisando',
        })
      }
    }
    setItens((a) => [...a, ...novos])
    novos.filter((n) => n.estado === 'analisando').forEach((n) => void analisar(n))
  }

  async function enviarTodos() {
    setEnviando(true)
    let enviados = 0
    for (const item of itens) {
      if (!(item.estado === 'pronto' || (item.estado === 'repetido' && item.enviarMesmoAssim)))
        continue
      if (!item.blob || !item.hash) continue
      mudar(item.chave, { estado: 'enviando' })
      const documentoId = crypto.randomUUID()
      const nomeArquivo =
        item.blob === item.arquivo
          ? item.arquivo.name
          : item.arquivo.name.replace(/\.[a-z0-9]+$/i, '.jpg')
      const mime =
        item.blob === item.arquivo ? tipoMime(item.arquivo.name, item.arquivo.type) : 'image/jpeg'
      const envio = await enviarArquivo(
        caminhoDocumento(clienteId, documentoId, 1, nomeArquivo),
        item.blob,
        mime,
      )
      const caminho = envio.caminho
      if (envio.erro) {
        mudar(item.chave, {
          estado: 'erro',
          erro:
            envio.erro === ESPACO_ESGOTADO
              ? ESPACO_ESGOTADO
              : 'Falha no envio. Verifique a internet e tente de novo.',
        })
        continue
      }
      const r = await registrarEnvio({
        documentoId,
        clienteId,
        tipoId: item.tipoId,
        nome: item.nome,
        validade: item.validade || null,
        caminho,
        nomeArquivo,
        tamanho: item.blob.size,
        mime,
        hash: item.hash,
        novaVersao: false,
        apoliceId: apoliceId ?? null,
        cotacaoId: cotacaoId ?? null,
        operacaoId: operacaoId ?? null,
        sinistroId: sinistroId ?? null,
      })
      if (r.erro) mudar(item.chave, { estado: 'erro', erro: r.erro })
      else {
        enviados++
        mudar(item.chave, { estado: 'enviado' })
      }
    }
    setEnviando(false)
    if (enviados) {
      toast.success(enviados === 1 ? 'Documento enviado.' : `${enviados} documentos enviados.`)
      setItens((a) => a.filter((i) => i.estado !== 'enviado'))
      router.refresh()
    }
  }

  const prontos = itens.filter(
    (i) => i.estado === 'pronto' || (i.estado === 'repetido' && i.enviarMesmoAssim),
  ).length
  const analisando = itens.some((i) => i.estado === 'analisando')

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        aria-label="Escolher arquivos ou arrastar para cá"
        onClick={() => entrada.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && entrada.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setArrastando(true)
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault()
          setArrastando(false)
          if (e.dataTransfer.files.length) adicionar(e.dataTransfer.files)
        }}
        className={cn(
          'rounded-cartao border-border hover:bg-muted focus-visible:ring-azul-violeta flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed px-4 py-8 text-center transition-colors focus-visible:ring-2 focus-visible:outline-none',
          arrastando && 'border-azul-violeta bg-muted',
        )}
      >
        <FileUp className="text-muted-foreground size-8" aria-hidden />
        <p className="text-sm font-medium">Arraste os arquivos para cá ou toque para escolher</p>
        <p className="text-muted-foreground text-xs">
          PDF, fotos (JPG, PNG, HEIC), Word ou Excel · até 20 MB cada
        </p>
        <input
          ref={entrada}
          type="file"
          multiple
          accept={ACEITOS}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) adicionar(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {itens.length > 0 && (
        <Card className="divide-border divide-y p-0">
          {itens.map((i) => {
            const tipo = tipos.find((t) => t.id === i.tipoId)
            const travado = i.estado === 'enviando' || i.estado === 'enviado' || i.estado === 'erro'
            return (
              <div key={i.chave} className="space-y-2 p-3">
                <div className="flex items-center gap-2 text-sm">
                  {i.estado === 'analisando' || i.estado === 'enviando' ? (
                    <Loader2
                      className="text-muted-foreground size-4 shrink-0 animate-spin"
                      aria-hidden
                    />
                  ) : i.estado === 'erro' || i.estado === 'repetido' ? (
                    <AlertTriangle className="text-status-atencao size-4 shrink-0" aria-hidden />
                  ) : (
                    <CheckCircle2 className="text-status-ok size-4 shrink-0" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1 truncate">{i.arquivo.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {tamanhoLegivel(i.blob?.size ?? i.arquivo.size)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="fantasma"
                    aria-label={`Tirar ${i.arquivo.name}`}
                    disabled={i.estado === 'enviando'}
                    onClick={() => setItens((a) => a.filter((x) => x.chave !== i.chave))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                {i.erro && <p className="text-status-erro text-xs">{i.erro}</p>}
                {i.estado === 'repetido' && i.repetido && (
                  <div className="text-xs">
                    <p>
                      Este arquivo já foi enviado como “{i.repetido.nome}” em{' '}
                      <Link
                        href={`/clientes/${i.repetido.clienteId}?aba=documentos`}
                        className="underline"
                      >
                        {i.repetido.clienteNome}
                      </Link>
                      {i.repetido.naLixeira ? ' (está na lixeira)' : ''}.
                    </p>
                    <label className="mt-1 flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!!i.enviarMesmoAssim}
                        onChange={(e) => mudar(i.chave, { enviarMesmoAssim: e.target.checked })}
                        className="accent-[var(--menu-ativo)]"
                      />
                      Enviar mesmo assim
                    </label>
                  </div>
                )}
                {!travado && (
                  <div className="grid gap-2 sm:grid-cols-[1fr_14rem_9rem]">
                    <Input
                      aria-label="Nome do documento"
                      value={i.nome}
                      onChange={(e) => mudar(i.chave, { nome: e.target.value })}
                    />
                    <select
                      aria-label="Tipo do documento"
                      value={i.tipoId}
                      onChange={(e) => mudar(i.chave, { tipoId: e.target.value })}
                      className="border-border bg-background rounded-campo min-h-11 border px-3 text-sm"
                    >
                      {tipos.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome}
                        </option>
                      ))}
                    </select>
                    {tipo?.tem_validade ? (
                      <Input
                        aria-label="Validade"
                        placeholder="Validade"
                        inputMode="numeric"
                        value={i.validade}
                        onChange={(e) =>
                          mudar(i.chave, { validade: MASCARAS.data(e.target.value) })
                        }
                      />
                    ) : (
                      <span />
                    )}
                  </div>
                )}
              </div>
            )
          })}
          <div className="flex items-center justify-between gap-2 p-3">
            <p className="text-muted-foreground text-xs">
              {analisando ? 'Conferindo os arquivos…' : `${prontos} pronto(s) para enviar`}
            </p>
            <Button
              type="button"
              onClick={enviarTodos}
              disabled={!prontos || enviando || analisando}
            >
              {enviando ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />}{' '}
              Enviar
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}
