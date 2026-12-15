import 'server-only'
import { randomUUID } from 'node:crypto'
import {
  anexoDeFatura,
  chaveFatura,
  competenciaDoEmail,
  ehCandidataFatura,
  inicioVarredura,
  lerBoleto,
  itemDaApolice,
  lerDemonstrativoPorto,
  pareceFatura,
  textoParaBusca,
} from '@/features/faturamento/fatura-email'
import { erroCurto } from '@/lib/rotinas'
import { BUCKET_DOCUMENTOS, caminhoDocumento } from '@/lib/storage'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { ErroMicrosoft, graph } from '../microsoft'
import { tokensDoUsuario } from '../token'
import { abrirPdfComSenhas, baixarPdfs, type Pdf } from './processar'
import { senhasDoDocumento } from '@/features/faturamento/fatura-email'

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
type Pasta = 'entrada' | 'enviados'

const CAMPOS_MENSAGEM =
  'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,body,bodyPreview,webLink'
const CAMPOS_LISTA =
  'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,bodyPreview,webLink'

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

// ---------------------------------------------------------------- Fila (Módulo 25.3)

/**
 * Põe na fila o e-mail que parece fatura (sem baixar nada: só olha remetente, destinatários,
 * assunto e o começo do texto). Devolve true se entrou agora.
 */
export async function enfileirarFatura(
  db: Db,
  usuarioId: string,
  msg: MensagemFatura,
  pasta: Pasta,
): Promise<boolean> {
  if (msg['@removed']) return false
  const remetente = (msg.from?.emailAddress?.address ?? '').toLowerCase()
  const assunto = (msg.subject ?? '').trim()
  const corpo = msg.body?.content ?? msg.bodyPreview ?? ''
  const candidata = ehCandidataFatura(
    {
      remetente,
      destinatarios: [...(msg.toRecipients ?? []), ...(msg.ccRecipients ?? [])].map(
        (r) => r.emailAddress?.address,
      ),
      assunto,
      corpo,
      temAnexo: !!msg.hasAttachments,
    },
    DOMINIO_INTERNO,
  )
  if (!candidata) return false
  const enviadoEm = msg.sentDateTime ?? msg.receivedDateTime ?? new Date().toISOString()
  const { data } = await db.rpc('fatura_fila_enfileirar', {
    p_usuario: usuarioId,
    p: {
      chave: chaveFatura(remetente, enviadoEm, assunto),
      mensagem_id: msg.id,
      pasta,
      assunto: assunto || '(sem assunto)',
      remetente,
      remetente_nome: msg.from?.emailAddress?.name ?? null,
      enviado_em: enviadoEm,
      email_link: msg.webLink ?? null,
    },
  })
  return data === true
}

/**
 * Lê uma fatura da fila: baixa o PDF, acha a apólice pelo número (no e-mail, no PDF ou no nome
 * do arquivo), marca a fatura do mês, lança a averbação com o valor do boleto e guarda o PDF
 * (Módulos 25.1 e 25.2). Erro de rede ou da Microsoft sobe para a fila tentar de novo.
 */
/**
 * Senhas para abrir a fatura protegida (Porto Seguro: 4 primeiros dígitos do CPF/CNPJ do
 * cliente). Primeiro os clientes das apólices citadas no e-mail; depois os das apólices abertas
 * (averbáveis) da Porto Seguro.
 */
async function senhasCandidatas(db: Db, textoEmail: string) {
  const [{ data: doEmail }, { data: porto }] = await Promise.all([
    db.rpc('fatura_achar_no_email', {
      p_competencia: null as unknown as string,
      p_enviado_em: new Date().toISOString(),
      p_textos: [textoEmail],
    }),
    db
      .from('apolices')
      .select('cliente_id, seguradoras!inner(nome)')
      .eq('tipo', 'aberta_averbavel')
      .ilike('seguradoras.nome', '%porto%')
      .limit(300),
  ])
  const ids = [
    ...new Set([
      ...(doEmail ?? []).map((a) => a.cliente_id),
      ...(porto ?? []).map((a) => a.cliente_id),
    ]),
  ]
  if (!ids.length) return []
  const { data: clientes } = await db.from('clientes').select('id, documento').in('id', ids)
  const doc = new Map((clientes ?? []).map((c) => [c.id, c.documento]))
  return [...new Set(ids.flatMap((id) => senhasDoDocumento(doc.get(id))))].slice(0, 80)
}

export async function lerFaturaDoEmail(
  db: Db,
  token: string,
  usuarioId: string,
  msg: MensagemFatura,
  links: Record<string, string> = {},
): Promise<{ achadas: number; marcadas: number }> {
  // Link do e-mail em cada caixa que o recebeu (o do Outlook só abre na caixa do dono).
  const emailLinks = { ...links, ...(msg.webLink ? { [usuarioId]: msg.webLink } : {}) }
  const nada = { achadas: 0, marcadas: 0 }
  if (!msg.hasAttachments) return nada
  const remetente = (msg.from?.emailAddress?.address ?? '').toLowerCase()
  const assunto = (msg.subject ?? '').trim()
  const corpo = msg.body?.content ?? msg.bodyPreview ?? ''

  const lista = await graph<{ value: Anexo[] }>(
    token,
    `/me/messages/${encodeURIComponent(msg.id)}/attachments?$select=id,name,contentType,size,isInline`,
  )
  const anexos = lista?.value ?? []
  if (!pareceFatura({ assunto, corpo, anexos })) return nada
  const pdfs = anexos.some(anexoDeFatura) ? await baixarPdfs(token, msg.id, 30) : []
  if (pdfs.some((p) => p.protegido)) {
    const senhas = await senhasCandidatas(
      db,
      textoParaBusca(assunto, corpo, ...anexos.map((a) => a.name)),
    )
    for (const p of pdfs) if (p.protegido) await abrirPdfComSenhas(p, senhas)
  }

  const enviadoEm = msg.sentDateTime ?? msg.receivedDateTime ?? new Date().toISOString()
  const competencia = competenciaDoEmail(assunto, corpo)
  const textos = [
    textoParaBusca(assunto, corpo, ...anexos.map((a) => a.name)),
    ...pdfs.map((p) => textoParaBusca(p.nome, p.texto)),
  ]
  const { data: achadas, error } = await db.rpc('fatura_achar_no_email', {
    p_competencia: competencia as unknown as string,
    p_enviado_em: enviadoEm,
    p_textos: textos,
  })
  if (error) throw new Error(error.message)
  if (!achadas?.length) return nada

  // Cada apólice fica com o PDF em que o número dela aparece; se só aparece no e-mail e há um
  // único PDF, é ele.
  const porApolice = new Map<string, { cliente_id: string; pdf: Pdf | null }>()
  for (const a of achadas) {
    const atual = porApolice.get(a.apolice_id)
    const pdf = a.indice > 0 ? (pdfs[a.indice - 1] ?? null) : pdfs.length === 1 ? pdfs[0]! : null
    // Entre vários PDFs, vale o da fatura (o que tem o demonstrativo de prêmios).
    const demonstrativo = (p: Pdf | null) => !!p && /demonstrativo\s+de\s+pr[eê]mios/i.test(p.texto)
    if (!atual || (!atual.pdf && pdf) || (pdf && !demonstrativo(atual.pdf) && demonstrativo(pdf)))
      porApolice.set(a.apolice_id, { cliente_id: a.cliente_id, pdf })
  }
  // Um PDF que serve a mais de uma apólice não dá o valor de nenhuma (não dá para separar).
  const usos = new Map<Pdf, number>()
  for (const v of porApolice.values()) if (v.pdf) usos.set(v.pdf, (usos.get(v.pdf) ?? 0) + 1)

  const referencia = dataSP(enviadoEm)
  // Porto: RCTR-C e RC-DC vêm no mesmo boleto. Se algum PDF do e-mail tem o demonstrativo de
  // prêmios com mais de um ramo, o valor de cada apólice sai da coluna dela (mesmo que o número
  // da apólice tenha sido achado em outro PDF, como o boleto ou a lista de averbações).
  const demonstrativo = pdfs
    .map((p) => ({ pdf: p, itens: lerDemonstrativoPorto(p.texto) }))
    .find((d) => d.itens.length > 1)
  const compartilhadas = [...porApolice].filter(
    ([, v]) => demonstrativo || (v.pdf && (usos.get(v.pdf) ?? 0) > 1),
  )
  const dadosApolice = new Map<string, { numero: string | null; ramo: string | null }>()
  if (compartilhadas.length) {
    const { data } = await db
      .from('apolices')
      .select('id, numero_apolice, ramos(nome)')
      .in(
        'id',
        compartilhadas.map(([id]) => id),
      )
    for (const a of data ?? [])
      dadosApolice.set(a.id, {
        numero: a.numero_apolice,
        ramo: (a.ramos as { nome: string } | null)?.nome ?? null,
      })
  }
  let marcadas = 0
  for (const [apoliceId, { cliente_id, pdf: pdfAchado }] of porApolice) {
    const dados = dadosApolice.get(apoliceId) ?? { numero: null, ramo: null }
    const itemDemonstrativo = demonstrativo ? itemDaApolice(demonstrativo.itens, dados) : null
    // Com demonstrativo, o PDF guardado na apólice é o da fatura.
    const pdf = itemDemonstrativo ? demonstrativo!.pdf : pdfAchado
    const item =
      itemDemonstrativo ??
      (pdf && (usos.get(pdf) ?? 0) > 1
        ? itemDaApolice(lerDemonstrativoPorto(pdf.texto), dados)
        : null)
    const boleto =
      !item && pdf && usos.get(pdf) === 1
        ? lerBoleto(`${pdf.texto}\n${corpo}`, referencia)
        : {
            valor: item?.valor ?? null,
            vencimento:
              (pdf ? lerBoleto(`${pdf.texto}\n${corpo}`, referencia).vencimento : null) ??
              pdfs.map((x) => lerBoleto(x.texto, referencia).vencimento).find(Boolean) ??
              lerBoleto(corpo, referencia).vencimento,
            premio_liquido: item?.premio_liquido ?? null,
            iof: item?.iof ?? null,
          }
    const documentoId = pdf ? await guardarPdf(db, usuarioId, cliente_id, apoliceId, pdf) : null
    const { data, error: erro } = await db.rpc('fatura_registrar', {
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
        email_links: emailLinks,
        documento_id: documentoId,
        valor: boleto.valor,
        vencimento: boleto.vencimento,
        premio_liquido: boleto.premio_liquido,
        iof: boleto.iof,
      },
    })
    if (erro) throw new Error(erro.message)
    if (data === 'marcada' || data === 'completada') marcadas++
  }
  return { achadas: porApolice.size, marcadas }
}

type Pagina = { value?: MensagemFatura[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string }

/** 1º dia do mês corrente (São Paulo), em UTC, para a primeira leitura. */
export function inicioDoMesSP() {
  const hoje = dataSP(new Date().toISOString())
  return `${hoje.slice(0, 7)}-01T03:00:00Z`
}

/**
 * Caixa de entrada só para faturas (delta próprio): a Central de Relacionamento e o Faturamento
 * mandam a fatura ao cliente com a equipe em cópia. Aqui só põe na fila (rápido); a leitura do
 * PDF é da rotina /api/rotinas/faturas. A primeira leitura começa no dia 1º do mês.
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
      $select: CAMPOS_MENSAGEM,
      $filter: `receivedDateTime ge ${inicioDoMesSP()}`,
    })}`
  let proximo: string | null = null
  let novas = 0
  while (url && Date.now() < prazo) {
    let pagina: Pagina | null
    try {
      pagina = await graph<Pagina>(token, url, {
        cabecalhos: { Prefer: 'outlook.body-content-type="text", odata.maxpagesize=50' },
      })
    } catch (e) {
      if (e instanceof ErroMicrosoft && (e.status === 410 || e.codigo === 'SyncStateNotFound')) {
        await db
          .from('integracoes_outlook')
          .update({ faturas_entrada_delta_link: null })
          .eq('usuario_id', usuarioId)
        return novas
      }
      throw e
    }
    // Página inteira de uma vez: só grava na fila, não baixa nada (não há como faltar tempo).
    for (const msg of pagina?.value ?? []) {
      if (await enfileirarFatura(db, usuarioId, msg, 'entrada')) novas++
    }
    if (pagina?.['@odata.deltaLink']) {
      proximo = pagina['@odata.deltaLink']
      url = ''
    } else {
      url = pagina?.['@odata.nextLink'] ?? ''
      proximo = url || proximo
    }
  }
  await db
    .from('integracoes_outlook')
    .update({ faturas_entrada_delta_link: proximo ?? deltaLink })
    .eq('usuario_id', usuarioId)
  return novas
}

/**
 * Varredura de segurança (uma vez por dia por caixa): lista todas as pastas e enviados desde o 1º dia do
 * mês anterior (nunca antes de dezembro/2026) e põe na fila o que escapou. Só lista; não baixa.
 * Caixa grande não termina numa rodada: devolve o cursor ("entrada|<link>" ou "enviados|<link>")
 * para continuar na próxima; `cursor: null` quer dizer que terminou.
 */
export async function varrerCaixas(
  db: Db,
  usuarioId: string,
  token: string,
  prazo: number,
  cursor: string | null,
): Promise<{ novas: number; cursor: string | null }> {
  // "desde:aaaa-mm-dd": varredura pedida à mão a partir dessa data (ex.: buscar desde setembro).
  const pedido = /^desde:(\d{4}-\d{2}-\d{2})$/.exec(cursor ?? '')
  if (pedido) cursor = null
  const desde = pedido
    ? `${pedido[1]}T03:00:00Z`
    : inicioVarredura(dataSP(new Date().toISOString()))
  // "entrada" lista TODAS as pastas da caixa (/me/messages): faturas movidas para pastas como
  // "Faturamento" também entram. Enviados vêm de novo à parte para ficarem marcados como enviados.
  const pastas = [
    ['entrada', '/me/messages'],
    ['enviados', '/me/mailFolders/sentitems/messages'],
  ] as const
  const inicio = (caminho: string) =>
    `${caminho}?${new URLSearchParams({
      $select: CAMPOS_LISTA,
      $filter: `receivedDateTime ge ${desde} and hasAttachments eq true`,
      $top: '50',
    })}`
  const [pastaCursor, ...resto] = (cursor ?? '').split('|')
  let indice = Math.max(
    0,
    pastas.findIndex(([p]) => p === pastaCursor),
  )
  let url = cursor && resto.length ? resto.join('|') : inicio(pastas[indice][1])
  let novas = 0
  while (indice < pastas.length) {
    const [pasta] = pastas[indice]
    if (Date.now() >= prazo) return { novas, cursor: `${pasta}|${url}` }
    const pagina = await graph<Pagina>(token, url)
    for (const msg of pagina?.value ?? []) {
      if (await enfileirarFatura(db, usuarioId, msg, pasta)) novas++
    }
    const proximo = pagina?.['@odata.nextLink']
    if (proximo) url = proximo
    else {
      indice++
      if (indice < pastas.length) url = inicio(pastas[indice][1])
    }
  }
  return { novas, cursor: null }
}

export type ResultadoFila = {
  varridas: number
  novas: number
  lidas: number
  marcadas: number
  sem_apolice: number
  erros: number
}

/**
 * Rotina da fila (a cada 5 minutos): varredura diária de cada caixa e leitura dos e-mails da
 * fila, do mais antigo ao mais novo, enquanto houver tempo.
 */
export async function processarFilaFaturas(
  prazo = Date.now() + 50_000,
  desde: string | null = null,
): Promise<ResultadoFila> {
  const db = criarClienteServico()
  const res: ResultadoFila = {
    varridas: 0,
    novas: 0,
    lidas: 0,
    marcadas: 0,
    sem_apolice: 0,
    erros: 0,
  }
  const tokens = new Map<string, string | null>()
  const tokenDe = async (usuarioId: string) => {
    if (!tokens.has(usuarioId)) {
      try {
        tokens.set(usuarioId, (await tokensDoUsuario(db, usuarioId)).access_token)
      } catch {
        tokens.set(usuarioId, null)
      }
    }
    return tokens.get(usuarioId) ?? null
  }

  // 1) Leitura da fila primeiro. Para de pegar itens com 15 s de folga (um e-mail com PDF
  // grande leva alguns segundos); o que ficar pela metade volta sozinho para a fila em 10 minutos.
  while (Date.now() < prazo - 15_000) {
    const { data: itens } = await db.rpc('fatura_fila_proximos', { p_limite: 3 })
    if (!itens?.length) break
    for (const item of itens) {
      if (Date.now() >= prazo - 8_000) {
        await db.rpc('fatura_fila_concluir', {
          p_id: item.id,
          p_situacao: 'processando',
          p_marcadas: 0,
          p_erro: '',
        })
        continue
      }
      try {
        const token = await tokenDe(item.usuario_id)
        if (!token) throw new Error('Outlook desconectado: conecte de novo em Configurações.')
        const msg = await graph<MensagemFatura>(
          token,
          `/me/messages/${encodeURIComponent(item.mensagem_id)}?$select=${CAMPOS_MENSAGEM}`,
          { cabecalhos: { Prefer: 'outlook.body-content-type="text"' } },
        )
        if (!msg) throw new Error('E-mail não encontrado na caixa.')
        const r = await lerFaturaDoEmail(
          db,
          token,
          item.usuario_id,
          msg,
          (item.links ?? {}) as Record<string, string>,
        )
        res.lidas++
        res.marcadas += r.marcadas
        if (r.achadas === 0) res.sem_apolice++
        await db.rpc('fatura_fila_concluir', {
          p_id: item.id,
          p_situacao: r.achadas > 0 ? 'identificada' : 'sem_apolice',
          p_marcadas: r.marcadas,
          p_erro: '',
        })
      } catch (e) {
        res.erros++
        const naoAchou = e instanceof ErroMicrosoft && e.status === 404
        await db.rpc('fatura_fila_concluir', {
          p_id: item.id,
          p_situacao: 'erro',
          p_marcadas: 0,
          p_erro: naoAchou ? 'E-mail não encontrado (apagado ou movido).' : erroCurto(e),
        })
      }
    }
  }

  // 2) Varredura diária no tempo que sobrar, continuando de onde parou. Varredura pedida à mão
  // (desde uma data): marca todas as caixas para recomeçar dessa data.
  if (desde) {
    await db
      .from('integracoes_outlook')
      .update({ faturas_varredura_cursor: `desde:${desde}` })
      .eq('ativo', true)
      .eq('emails_ativo', true)
  }
  const hoje = `${dataSP(new Date().toISOString())}T03:00:00Z`
  const { data: caixas } = await db
    .from('integracoes_outlook')
    .select('usuario_id, faturas_varredura_cursor')
    .eq('ativo', true)
    .eq('emails_ativo', true)
    .or(
      `faturas_varredura_em.is.null,faturas_varredura_em.lt.${hoje},faturas_varredura_cursor.not.is.null`,
    )
  const prazoVarredura = prazo - 3_000
  for (const c of caixas ?? []) {
    if (Date.now() >= prazoVarredura) break
    const token = await tokenDe(c.usuario_id)
    if (!token) continue
    try {
      const r = await varrerCaixas(
        db,
        c.usuario_id,
        token,
        prazoVarredura,
        c.faturas_varredura_cursor,
      )
      res.novas += r.novas
      if (r.cursor) {
        await db
          .from('integracoes_outlook')
          .update({ faturas_varredura_cursor: r.cursor })
          .eq('usuario_id', c.usuario_id)
        break
      }
      res.varridas++
      await db
        .from('integracoes_outlook')
        .update({ faturas_varredura_em: new Date().toISOString(), faturas_varredura_cursor: null })
        .eq('usuario_id', c.usuario_id)
    } catch {
      // Link vencido ou erro: recomeça a caixa na próxima rodada.
      await db
        .from('integracoes_outlook')
        .update({ faturas_varredura_cursor: null })
        .eq('usuario_id', c.usuario_id)
    }
  }
  return res
}
