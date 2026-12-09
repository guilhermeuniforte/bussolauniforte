import 'server-only'
import { randomUUID } from 'node:crypto'
import {
  anexoDeFatura,
  competenciaDoEmail,
  destinatariosExternos,
  ehLembrete,
  lerBoleto,
  pareceFatura,
  textoParaBusca,
} from '@/features/faturamento/fatura-email'
import { BUCKET_DOCUMENTOS, caminhoDocumento } from '@/lib/storage'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { ErroMicrosoft, graph } from '../microsoft'
import { baixarPdfs, type Pdf } from './processar'

export const DOMINIO_INTERNO = 'uniforteseguros.com.br'

type Endereco = { emailAddress?: { address?: string; name?: string } }
export type MensagemFatura = {
  id: string
  '@removed'?: unknown
  subject?: string | null
  from?: Endereco | null
  toRecipients?: Endereco[]
  ccRecipients?: Endereco[]
  receivedDateTime?: string
  sentDateTime?: string
  hasAttachments?: boolean
  body?: { content?: string } | null
  bodyPreview?: string
  webLink?: string
}
type Anexo = { id: string; name: string; contentType?: string; size: number; isInline?: boolean }
type Db = ReturnType<typeof criarClienteServico>

const dataSP = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso))

/** Guarda o PDF nos documentos do cliente/apólice (sem duplicar pelo hash). Devolve o id. */
async function guardarPdf(
  db: Db,
  usuarioId: string,
  clienteId: string,
  apoliceId: string,
  pdf: Pdf,
) {
  const { data: existente } = await db.rpc('email_documento_por_hash', { p_hash: pdf.hash })
  if (existente) return existente as unknown as string
  const documentoId = randomUUID()
  const caminho = caminhoDocumento(clienteId, documentoId, 1, pdf.nome)
  const envio = await db.storage
    .from(BUCKET_DOCUMENTOS)
    .upload(caminho, pdf.bytes, { contentType: 'application/pdf', upsert: false })
  if (envio.error) return null
  const { error } = await db.rpc('email_registrar_documento', {
    p_usuario: usuarioId,
    p_documento: documentoId,
    p_cliente: clienteId,
    p_apolice: apoliceId,
    p_endosso: null as unknown as string,
    p_sinistro: null as unknown as string,
    p_tipo: 'Boleto',
    p_nome: pdf.nome.replace(/\.pdf$/i, ''),
    p_caminho: caminho,
    p_nome_arquivo: pdf.nome,
    p_tamanho: pdf.bytes.length,
    p_hash: pdf.hash,
  })
  if (error) {
    await db.storage.from(BUCKET_DOCUMENTOS).remove([caminho])
    return null
  }
  return documentoId
}

/**
 * Fatura mandada ao cliente por alguém da corretora (Central de Relacionamento ou um corretor),
 * com PDF anexo e o número da apólice de transporte no e-mail ou no PDF: marca a fatura do mês,
 * lança a averbação com o valor do boleto e guarda o PDF (Módulo 25.1). Devolve quantas achou.
 */
export async function registrarFaturasDoEmail(
  db: Db,
  token: string,
  usuarioId: string,
  msg: MensagemFatura,
): Promise<number> {
  if (msg['@removed'] || !msg.hasAttachments) return 0
  const remetente = (msg.from?.emailAddress?.address ?? '').toLowerCase()
  if (!remetente.endsWith(`@${DOMINIO_INTERNO}`)) return 0
  const para = destinatariosExternos(
    [...(msg.toRecipients ?? []), ...(msg.ccRecipients ?? [])].map((r) => r.emailAddress?.address),
    DOMINIO_INTERNO,
  )
  if (para.length === 0) return 0
  const assunto = (msg.subject ?? '').trim()
  const corpo = msg.body?.content ?? msg.bodyPreview ?? ''
  // Lembrete de pagamento da Central não é o envio da fatura.
  if (ehLembrete(assunto)) return 0
  // Filtro barato antes de baixar anexos: palavra de fatura no assunto ou no começo do texto.
  if (!pareceFatura({ assunto, corpo, anexos: [{ name: 'x.pdf' }] })) return 0

  const lista = await graph<{ value: Anexo[] }>(
    token,
    `/me/messages/${encodeURIComponent(msg.id)}/attachments?$select=id,name,contentType,size,isInline`,
  ).catch(() => null)
  const anexos = lista?.value ?? []
  if (!pareceFatura({ assunto, corpo, anexos })) return 0
  const pdfs = anexos.some(anexoDeFatura) ? await baixarPdfs(token, msg.id, 30) : []

  const enviadoEm = msg.sentDateTime ?? msg.receivedDateTime ?? new Date().toISOString()
  const competencia = competenciaDoEmail(assunto, corpo)
  const textos = [
    textoParaBusca(assunto, corpo, ...anexos.map((a) => a.name)),
    ...pdfs.map((p) => textoParaBusca(p.nome, p.texto)),
  ]
  const { data: achadas } = await db.rpc('fatura_achar_no_email', {
    p_competencia: competencia as unknown as string,
    p_enviado_em: enviadoEm,
    p_textos: textos,
  })
  if (!achadas?.length) return 0

  // Cada apólice fica com o PDF em que o número dela aparece; se só aparece no e-mail e há um
  // único PDF, é ele.
  const porApolice = new Map<string, { cliente_id: string; pdf: Pdf | null }>()
  for (const a of achadas) {
    const atual = porApolice.get(a.apolice_id)
    const pdf = a.indice > 0 ? (pdfs[a.indice - 1] ?? null) : pdfs.length === 1 ? pdfs[0]! : null
    if (!atual || (!atual.pdf && pdf))
      porApolice.set(a.apolice_id, { cliente_id: a.cliente_id, pdf })
  }
  // Um PDF que serve a mais de uma apólice não dá o valor de nenhuma (não dá para separar).
  const usos = new Map<Pdf, number>()
  for (const v of porApolice.values()) if (v.pdf) usos.set(v.pdf, (usos.get(v.pdf) ?? 0) + 1)

  const referencia = dataSP(enviadoEm)
  let feitas = 0
  for (const [apoliceId, { cliente_id, pdf }] of porApolice) {
    const boleto =
      pdf && usos.get(pdf) === 1
        ? lerBoleto(`${pdf.texto}\n${corpo}`, referencia)
        : {
            valor: null,
            vencimento: lerBoleto(corpo, referencia).vencimento,
            premio_liquido: null,
            iof: null,
          }
    const documentoId = pdf ? await guardarPdf(db, usuarioId, cliente_id, apoliceId, pdf) : null
    const { data } = await db.rpc('fatura_registrar', {
      p_usuario: usuarioId,
      p: {
        apolice_id: apoliceId,
        // O mês escrito na própria fatura (PDF ou nome do arquivo) vale mais que o do e-mail.
        competencia: (pdf ? competenciaDoEmail(pdf.nome, pdf.texto) : null) ?? competencia,
        enviado_em: enviadoEm,
        remetente,
        remetente_nome: msg.from?.emailAddress?.name ?? null,
        assunto: assunto || '(sem assunto)',
        email_link: msg.webLink ?? null,
        documento_id: documentoId,
        valor: boleto.valor,
        vencimento: boleto.vencimento,
        premio_liquido: boleto.premio_liquido,
        iof: boleto.iof,
      },
    })
    if (data === 'marcada' || data === 'completada') feitas++
  }
  return feitas
}

/** 1º dia do mês corrente (São Paulo), em UTC, para a primeira leitura. */
export function inicioDoMesSP() {
  const hoje = dataSP(new Date().toISOString())
  return `${hoje.slice(0, 7)}-01T03:00:00Z`
}

type Pagina = { value?: MensagemFatura[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string }

/**
 * Caixa de entrada só para faturas (delta próprio): a Central de Relacionamento manda a fatura
 * ao cliente com a equipe em cópia. A primeira leitura começa no dia 1º do mês.
 */
export async function processarFaturasEntrada(
  usuarioId: string,
  token: string,
  deltaLink: string | null,
  prazo: number,
): Promise<number> {
  const db = criarClienteServico()
  let url =
    deltaLink ??
    `/me/mailFolders/inbox/messages/delta?${new URLSearchParams({
      $select:
        'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,body,webLink',
      $filter: `receivedDateTime ge ${inicioDoMesSP()}`,
    })}`
  let proximo: string | null = null
  let feitas = 0
  while (url && Date.now() < prazo) {
    let pagina: Pagina | null
    try {
      pagina = await graph<Pagina>(token, url, {
        cabecalhos: { Prefer: 'outlook.body-content-type="text", odata.maxpagesize=25' },
      })
    } catch (e) {
      if (e instanceof ErroMicrosoft && (e.status === 410 || e.codigo === 'SyncStateNotFound')) {
        await db
          .from('integracoes_outlook')
          .update({ faturas_entrada_delta_link: null })
          .eq('usuario_id', usuarioId)
        return feitas
      }
      throw e
    }
    let interrompido = false
    for (const msg of pagina?.value ?? []) {
      if (Date.now() >= prazo) {
        interrompido = true
        break
      }
      try {
        feitas += await registrarFaturasDoEmail(db, token, usuarioId, msg)
      } catch (e) {
        if (e instanceof ErroMicrosoft && e.status === 401) throw e
      }
    }
    if (interrompido) {
      proximo = url
      break
    }
    if (pagina?.['@odata.deltaLink']) {
      proximo = pagina['@odata.deltaLink']
      url = ''
    } else {
      url = pagina?.['@odata.nextLink'] ?? ''
      proximo = url || proximo
    }
  }
  if (url && Date.now() >= prazo) proximo = url
  await db
    .from('integracoes_outlook')
    .update({ faturas_entrada_delta_link: proximo ?? deltaLink })
    .eq('usuario_id', usuarioId)
  return feitas
}
