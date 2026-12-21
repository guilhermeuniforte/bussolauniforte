'use client'

import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { registrarEnvio } from '@/features/documentos/acoes'
import {
  caminhoDocumento,
  ESPACO_ESGOTADO,
  LIMITE_ARQUIVO,
  LIMITE_GRATIS,
  LIMITE_GRATIS_R2,
  tamanhoLegivel,
  tipoMime,
} from '@/lib/storage'
import { calcularHash, enviarArquivo } from '@/lib/storage/navegador'
import { marcarImportadoSac } from '../acoes'
import type { ApoliceSac } from '../dados'
import {
  ehPdfDaApolice,
  LIMITE_SO_PDF,
  mensagemArquivoSchema,
  normalizarNumeroSac,
  ORIGEM_SAC,
  tipoPeloNome,
} from '../protocolo'

type Props = {
  apolices: ApoliceSac[]
  tipos: { id: string; nome: string }[]
  espaco: number
  hashes: string[]
  usaR2: boolean
}
type Linha = { quando: string; texto: string; tom: 'ok' | 'pulado' | 'erro' | 'info' }
type Resultado = { situacao: 'enviado' | 'pulado' | 'erro'; motivo?: string }

const agora = () => new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })

/**
 * Aba receptora (Módulo 46): fica aberta ao lado do SacWeb. Só aceita mensagens do endereço do
 * SacWeb; cada arquivo recebido vai para o Storage com a sessão de quem está logado e vira um
 * documento da apólice. Nunca apaga nada.
 */
export function ReceptorSac({ apolices, tipos, espaco, hashes, usaR2 }: Props) {
  const limite = usaR2 ? LIMITE_GRATIS_R2 : LIMITE_GRATIS
  const limiteSoPdf = usaR2 ? LIMITE_GRATIS_R2 * 0.9 : LIMITE_SO_PDF
  const [conectado, setConectado] = useState(false)
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [contagem, setContagem] = useState({ enviados: 0, pulados: 0, erros: 0, bytes: 0 })
  const [usado, setUsado] = useState(espaco)
  const estado = useRef({ usado: espaco, hashes: new Set(hashes), fila: Promise.resolve() })
  const porId = useRef(new Map(apolices.map((a) => [a.id, a])))

  useEffect(() => {
    const anotar = (texto: string, tom: Linha['tom']) =>
      setLinhas((l) => [{ quando: agora(), texto, tom }, ...l].slice(0, 300))

    async function processar(dados: unknown): Promise<Resultado> {
      const v = mensagemArquivoSchema.safeParse(dados)
      if (!v.success) return { situacao: 'erro', motivo: 'mensagem inválida' }
      const m = v.data
      const ap = porId.current.get(m.apoliceId)
      if (!ap) return { situacao: 'erro', motivo: 'apólice não encontrada na Bússola' }
      // O SacWeb devolve tudo como application/octet-stream; o Storage só aceita os tipos liberados.
      const blob = new Blob([m.arquivo], { type: tipoMime(m.nomeArquivo, '') || m.arquivo.type })
      const mime = tipoMime(m.nomeArquivo, '')
      if (!mime) return { situacao: 'pulado', motivo: 'formato não aceito' }
      if (blob.size === 0 || blob.size > LIMITE_ARQUIVO)
        return { situacao: 'pulado', motivo: 'arquivo vazio ou acima de 20 MB' }
      const st = estado.current
      if (st.usado + blob.size > limiteSoPdf && !ehPdfDaApolice(m.nomeArquivo, m.tipoSac))
        return { situacao: 'pulado', motivo: 'espaço grátis perto do limite: só o PDF da apólice' }
      if (st.usado + blob.size > limite * (usaR2 ? 0.97 : 0.9))
        return { situacao: 'pulado', motivo: 'espaço grátis esgotado' }
      const hash = await calcularHash(blob)
      if (st.hashes.has(hash)) return { situacao: 'pulado', motivo: 'já está na Bússola' }
      const documentoId = crypto.randomUUID()
      const envio = await enviarArquivo(
        caminhoDocumento(ap.clienteId, documentoId, 1, m.nomeArquivo),
        blob,
        mime,
      )
      const caminho = envio.caminho
      if (envio.erro === ESPACO_ESGOTADO)
        return { situacao: 'pulado', motivo: 'espaço grátis esgotado' }
      if (envio.erro) return { situacao: 'erro', motivo: 'falha no envio ao armazenamento' }
      const r = await registrarEnvio({
        documentoId,
        clienteId: ap.clienteId,
        tipoId: tipoPeloNome(m.nomeArquivo, tipos, m.tipoSac) ?? '',
        nome: m.nomeArquivo.replace(/\.[a-z0-9]+$/i, '').slice(0, 200) || 'Anexo do SAC',
        validade: null,
        caminho,
        nomeArquivo: m.nomeArquivo,
        tamanho: blob.size,
        mime,
        hash,
        novaVersao: false,
        apoliceId: ap.id,
      })
      if (r.erro) return { situacao: 'erro', motivo: r.erro }
      await marcarImportadoSac(documentoId, m.codigoSac)
      st.hashes.add(hash)
      st.usado += blob.size
      setUsado(st.usado)
      return { situacao: 'enviado' }
    }

    function aoReceber(e: MessageEvent) {
      if (e.origin !== ORIGEM_SAC || !e.source) return
      const fonte = e.source as Window
      const responder = (msg: unknown) => fonte.postMessage(msg, ORIGEM_SAC)
      const dados = e.data as { tipo?: string; id?: string; texto?: string; nomeArquivo?: string }
      if (dados?.tipo === 'ola') {
        setConectado(true)
        anotar('SacWeb conectado.', 'info')
        responder({
          tipo: 'lista',
          apolices: apolices.map((a) => ({
            id: a.id,
            numero: normalizarNumeroSac(a.numero),
            seguradora: a.seguradora,
            cliente: a.cliente,
          })),
          espaco: estado.current.usado,
          limiteSoPdf,
        })
      } else if (dados?.tipo === 'log' && typeof dados.texto === 'string') {
        anotar(dados.texto.slice(0, 300), 'info')
      } else if (dados?.tipo === 'arquivo') {
        // Um arquivo por vez, na ordem em que chegam.
        estado.current.fila = estado.current.fila.then(async () => {
          let r: Resultado
          try {
            r = await processar(e.data)
          } catch {
            r = { situacao: 'erro', motivo: 'erro inesperado' }
          }
          const ap = porId.current.get((e.data as { apoliceId?: string }).apoliceId ?? '')
          const rotulo = `${ap?.cliente ?? ''} · ${ap?.numero ?? ''} · ${dados.nomeArquivo ?? ''}`
          anotar(
            r.situacao === 'enviado'
              ? `Anexado: ${rotulo}`
              : `${r.situacao === 'pulado' ? 'Pulado' : 'Erro'} (${r.motivo}): ${rotulo}`,
            r.situacao === 'enviado' ? 'ok' : r.situacao,
          )
          setContagem((c) => ({
            enviados: c.enviados + (r.situacao === 'enviado' ? 1 : 0),
            pulados: c.pulados + (r.situacao === 'pulado' ? 1 : 0),
            erros: c.erros + (r.situacao === 'erro' ? 1 : 0),
            bytes:
              c.bytes +
              (r.situacao === 'enviado' ? ((e.data as { arquivo?: Blob }).arquivo?.size ?? 0) : 0),
          }))
          responder({ tipo: 'resultado', id: dados.id, ...r, espaco: estado.current.usado })
        })
      }
    }

    window.addEventListener('message', aoReceber)
    window.opener?.postMessage({ tipo: 'pronto' }, ORIGEM_SAC)
    return () => window.removeEventListener('message', aoReceber)
  }, [apolices, tipos, limite, limiteSoPdf, usaR2])

  const pct = Math.round((usado / limite) * 100)
  return (
    <div className="space-y-4">
      <Alert tom={conectado ? 'sucesso' : 'atencao'}>
        {conectado
          ? 'SacWeb conectado: deixe esta aba e a do SacWeb abertas até o fim.'
          : 'Aguardando o SacWeb. Esta aba só recebe arquivos do endereço do SacWeb.'}
      </Alert>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ['Apólices na Bússola', String(apolices.length)],
          ['Anexados', String(contagem.enviados)],
          ['Pulados', String(contagem.pulados)],
          ['Erros', String(contagem.erros)],
          [usaR2 ? 'Espaço no R2' : 'Espaço usado', `${tamanhoLegivel(usado)} (${pct}%)`],
        ].map(([r, v]) => (
          <div key={r} className="rounded-lg border p-3">
            <dt className="text-muted-foreground text-xs">{r}</dt>
            <dd className="text-lg font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <ol className="max-h-[60vh] space-y-1 overflow-auto rounded-lg border p-3 text-sm">
        {linhas.length === 0 && <li className="text-muted-foreground">Nada recebido ainda.</li>}
        {linhas.map((l, i) => (
          <li
            key={`${l.quando}-${i}`}
            className={
              l.tom === 'erro'
                ? 'text-destructive'
                : l.tom === 'pulado'
                  ? 'text-muted-foreground'
                  : ''
            }
          >
            <span className="text-muted-foreground mr-2 tabular-nums">{l.quando}</span>
            {l.texto}
          </li>
        ))}
      </ol>
    </div>
  )
}
