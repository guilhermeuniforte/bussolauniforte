import 'server-only'
import { createHash, randomUUID } from 'node:crypto'
import { BUCKET_DOCUMENTOS, caminhoDocumento } from '@/lib/storage'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import type { Json } from '@/lib/supabase/database.types'
import { trechoDoEmail } from '@/features/andamentos/trecho-email'
import { prospectDoEmail } from './prospect'
import { etapaJornada } from '@/features/jornada/etapas'
import { lerAssuntoSinistroTransporte } from '@/features/sinistros/assunto-transporte'
import {
  apoliceCompleta,
  lerApoliceDoPdf,
  lerComissao,
  type RamoLeitura,
  type SeguradoraLeitura,
} from '@/features/apolices/leitura-pdf'
import { ErroMicrosoft, graph, graphBytes } from '../microsoft'
import {
  ROTULO_CATEGORIA,
  TIPO_DOCUMENTO,
  normalizarNumero,
  etapaDoEmail,
  reconhecer,
  valeOlhar,
  type ContextoEmail,
  type Reconhecido,
} from './reconhecer'

/** E-mails internos da corretora (encaminhamentos entre colegas). */
const DOMINIO_INTERNO = 'uniforteseguros.com.br'
const MAX_PDF = 15 * 1024 * 1024
const MAX_PDFS_POR_EMAIL = 5
/** Categorias que viram caso em andamento: guardam o trecho do e-mail. */
const CATEGORIAS_ANDAMENTO = new Set<string>(['endosso', 'renovacao', 'cotacao', 'sinistro'])

type Mensagem = {
  id: string
  '@removed'?: unknown
  subject?: string | null
  from?: { emailAddress?: { address?: string; name?: string } } | null
  receivedDateTime?: string
  hasAttachments?: boolean
  body?: { content?: string } | null
  bodyPreview?: string
  webLink?: string
  toRecipients?: { emailAddress?: { address?: string } }[]
  ccRecipients?: { emailAddress?: { address?: string } }[]
}
type ContextoLeitura = {
  seguradoras: SeguradoraLeitura[]
  ramos: RamoLeitura[]
  dominiosSeguradoras: string[]
}
type Pagina = { value?: Mensagem[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string }
type Anexo = { id: string; name: string; contentType?: string; size: number; isInline?: boolean }
export type Pdf = {
  nome: string
  bytes: Buffer
  texto: string
  hash: string
  /** PDF com senha que ainda não foi aberto. */
  protegido?: boolean
}

type ApoliceAchada = {
  id: string
  cliente_id: string
  seguradora_id: string
  numero_apolice: string | null
  numero_proposta: string | null
  emitida_em: string | null
  cancelada_em: string | null
  achado_por: string
}
type SinistroAchado = {
  id: string
  apolice_id: string
  cliente_id: string
  numero_sinistro: string | null
}
type Achados = {
  apolices: ApoliceAchada[]
  sinistros: SinistroAchado[]
  clientes: { id: string; nome: string }[]
}

export type ResultadoEmails = {
  lidos: number
  reconhecidos: number
  feitos: number
  pendentes: number
}

/**
 * Texto do PDF. Documentos: as 6 primeiras páginas; faturas: até 30 (o boleto costuma vir no fim).
 * `protegido`: o PDF pede senha (ex.: faturas da Porto Seguro, senha = 4 primeiros dígitos do
 * CPF/CNPJ do cliente; Módulo 37). PDF escaneado segue sem o texto (o arquivo ainda é guardado).
 */
async function lerTextoPdf(bytes: Buffer, maxPaginas: number, senha?: string) {
  try {
    const { extractText, getDocumentProxy } = await import('unpdf')
    // Cópia: o pdf.js toma posse do buffer.
    const pdf = await getDocumentProxy(new Uint8Array(bytes), senha ? { password: senha } : {})
    const total = Math.min(pdf.numPages, maxPaginas)
    const pages = Array.from({ length: total }, (_, i) => i + 1)
    const { text } = await extractText(pdf, { mergePages: true, pages })
    return { texto: text.slice(0, maxPaginas > 6 ? 200_000 : 60_000), protegido: false }
  } catch (e) {
    return { texto: '', protegido: (e as { name?: string })?.name === 'PasswordException' }
  }
}

/** Tenta abrir um PDF protegido com cada senha; na certa, preenche o texto. */
export async function abrirPdfComSenhas(pdf: Pdf, senhas: string[], maxPaginas = 30) {
  for (const senha of senhas) {
    const r = await lerTextoPdf(pdf.bytes, maxPaginas, senha)
    if (!r.protegido) {
      pdf.texto = r.texto
      pdf.protegido = false
      return true
    }
  }
  return false
}

export async function baixarPdfs(token: string, msgId: string, maxPaginas = 6): Promise<Pdf[]> {
  const lista = await graph<{ value: Anexo[] }>(
    token,
    `/me/messages/${encodeURIComponent(msgId)}/attachments?$select=id,name,contentType,size,isInline`,
  )
  const pdfs = (lista?.value ?? [])
    .filter(
      (a) =>
        !a.isInline &&
        a.size <= MAX_PDF &&
        (/pdf/i.test(a.contentType ?? '') || /\.pdf$/i.test(a.name)),
    )
    .slice(0, MAX_PDFS_POR_EMAIL)
  const resultado: Pdf[] = []
  for (const a of pdfs) {
    const bytes = await graphBytes(
      token,
      `/me/messages/${encodeURIComponent(msgId)}/attachments/${encodeURIComponent(a.id)}/$value`,
    )
    if (!bytes || bytes.length === 0) continue
    resultado.push({
      nome: a.name.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 180) || 'anexo.pdf',
      bytes,
      ...(await lerTextoPdf(bytes, maxPaginas)),
      hash: createHash('sha256').update(bytes).digest('hex'),
    })
  }
  return resultado
}

/** Parâmetro opcional das funções do banco: vazio vira null (uuid/date não aceitam ''). */
const nulo = (v: string | null | undefined) => (v ? v : null) as unknown as string

const dataSP = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso))

/**
 * O e-mail foi enviado ao segurado? Há destinatário de fora (nem da Uniforte, nem de seguradora,
 * nem quem mandou). Módulo 40.
 */
function enviadoAoSegurado(msg: Mensagem, leitura: ContextoLeitura) {
  const remetente = (msg.from?.emailAddress?.address ?? '').toLowerCase()
  return [...(msg.toRecipients ?? []), ...(msg.ccRecipients ?? [])]
    .map((r) => (r.emailAddress?.address ?? '').toLowerCase())
    .some((e) => {
      const dominio = e.split('@')[1] ?? ''
      return (
        !!dominio &&
        e !== remetente &&
        dominio !== DOMINIO_INTERNO &&
        !leitura.dominiosSeguradoras.some((d) => dominio === d || dominio.endsWith(`.${d}`))
      )
    })
}

/** Decide e executa as ações de um e-mail reconhecido. Devolve o registro para emails_processados. */
async function agir(
  usuarioId: string,
  msg: Mensagem,
  r: Reconhecido,
  pdfs: Pdf[],
  achados: Achados,
  leitura: ContextoLeitura,
) {
  const db = criarClienteServico()
  const remetente = (msg.from?.emailAddress?.address ?? '').toLowerCase()
  const assunto = (msg.subject ?? '').trim()
  const recebido = msg.receivedDateTime ?? new Date().toISOString()
  const acoes: Record<string, unknown>[] = []
  const resumo: string[] = []
  let situacao: 'feito' | 'pendente' = 'feito'

  const apolicesIds = [...new Set(achados.apolices.map((a) => a.id))]
  const sinistro = achados.sinistros[0] ?? null
  const apolice =
    (sinistro && achados.apolices.find((a) => a.id === sinistro.apolice_id)) ??
    (apolicesIds.length === 1 ? achados.apolices[0]! : null)
  const apoliceId = sinistro?.apolice_id ?? apolice?.id ?? null
  const clienteId =
    apolice?.cliente_id ??
    sinistro?.cliente_id ??
    (achados.clientes.length === 1 ? achados.clientes[0]!.id : null) ??
    r.clienteRemetenteId

  // Sinistro de transporte (Módulo 43): o assunto traz segurado, prejuízo, nº da seguradora e da
  // Serra. Acha (ou abre) o sinistro do cliente na apólice de transporte da seguradora.
  const transporte =
    r.categoria === 'sinistro' && !sinistro ? lerAssuntoSinistroTransporte(assunto) : null
  if (transporte && (transporte.numeroSeguradora || transporte.serra || clienteId)) {
    const corpo = (msg.bodyPreview ?? '').trim().slice(0, 600)
    const { data } = await db.rpc('email_sinistro_transporte', {
      p_usuario: usuarioId,
      p_cliente: clienteId ?? '',
      p: {
        ...transporte,
        texto: `E-mail de ${remetente}: ${assunto}${corpo ? `\n${corpo}` : ''}`.slice(0, 3000),
        quando: recebido,
      },
    })
    const acao = data as {
      tipo: string
      id: string
      cliente_id: string
      apolice_id: string
    } | null
    if (acao) {
      return {
        categoria: 'sinistro' as const,
        situacao: 'feito' as const,
        resumo:
          acao.tipo === 'sinistro_criado'
            ? 'Sinistro de transporte aberto na apólice do cliente.'
            : 'Andamento registrado no sinistro de transporte.',
        acoes: [...acoes, acao],
        clienteId: acao.cliente_id,
        apoliceId: acao.apolice_id,
        sinistroId: acao.id,
      }
    }
  }

  if (!apoliceId && !clienteId) {
    // Nada na Bússola para ligar. Só registra se for claramente de seguro (seguradora/colega + tipo).
    if (!((r.seguradoraId || r.interno) && r.categoria)) return null
    const numeros = [...r.apolicesTexto, ...r.sinistros].slice(0, 3).join(', ')
    return {
      categoria: r.categoria,
      situacao: 'pendente' as const,
      resumo: `${ROTULO_CATEGORIA[r.categoria]}${r.seguradoraNome ? ` da ${r.seguradoraNome}` : ''}: não achei ${
        numeros ? `o número ${numeros}` : 'a apólice ou o cliente'
      } na Bússola. Confira e cadastre, se for o caso.`,
      acoes,
      clienteId: null,
      apoliceId: null,
      sinistroId: null,
    }
  }
  // Apólice enviada ao segurado: cada PDF vira (ou confirma) uma apólice (Módulo 40).
  const paraSegurado =
    r.categoria === 'apolice_emitida' && !!clienteId && enviadoAoSegurado(msg, leitura)
  const apolicePorPdf = new Map<string, string>()
  if (apolicesIds.length > 1 && !sinistro && !paraSegurado) {
    situacao = 'pendente'
    resumo.push(`O e-mail cita ${apolicesIds.length} apólices diferentes; nada foi alterado.`)
  }

  const categoria = r.categoria ?? (r.clienteRemetenteId && !apoliceId ? 'cliente' : 'outro')
  let endossoId: string | null = null
  let sinistroId: string | null = sinistro?.id ?? null

  if (situacao === 'feito') {
    switch (categoria) {
      case 'apolice_emitida': {
        if (paraSegurado && clienteId) {
          for (const pdf of pdfs) {
            const lida = lerApoliceDoPdf(pdf.texto, leitura, msg.subject ?? '')
            if (!apoliceCompleta(lida)) continue
            const numeros = [lida.numeroApolice, lida.numeroProposta]
              .filter((n): n is string => !!n)
              .map(normalizarNumero)
            const { data: ach } = await db.rpc('email_achar', {
              p_apolices: numeros,
              p_sinistros: [],
              p_documentos: [],
              p_placas: [],
              p_seguradora: nulo(lida.seguradoraId),
            })
            const existente = ((ach as unknown as Achados | null)?.apolices ?? [])[0]
            if (existente) {
              apolicePorPdf.set(pdf.hash, existente.id)
              if (!existente.emitida_em) {
                const { data } = await db.rpc('email_emitir_apolice', {
                  p_usuario: usuarioId,
                  p_apolice: existente.id,
                  p_numero: nulo(lida.numeroApolice),
                  p_data: dataSP(recebido),
                })
                if (data) acoes.push(data as Record<string, unknown>)
              }
              continue
            }
            const { data: novaId } = await db.rpc('email_cadastrar_apolice', {
              p_usuario: usuarioId,
              p: {
                cliente_id: clienteId,
                seguradora_id: lida.seguradoraId,
                ramo_id: lida.ramoId,
                numero_apolice: lida.numeroApolice,
                numero_proposta: lida.numeroProposta,
                inicio: lida.inicio,
                fim: lida.fim,
                premio_liquido: lida.premioLiquido,
                iof: lida.iof,
                percentual_comissao: lida.percentualComissao,
                assunto,
                remetente,
              } as unknown as Json,
            })
            if (novaId) {
              apolicePorPdf.set(pdf.hash, novaId as string)
              acoes.push({ tipo: 'apolice_cadastrada', id: novaId })
              resumo.push(
                `Apólice ${lida.numeroApolice ?? lida.numeroProposta} cadastrada pelo e-mail (confira a comissão).`,
              )
            }
          }
          if (apolicePorPdf.size) break
        }
        if (apolice && (!apolice.numero_apolice || !apolice.emitida_em)) {
          const propostaN = apolice.numero_proposta ? normalizarNumero(apolice.numero_proposta) : ''
          const numero = r.apolicesTexto.find((x) => normalizarNumero(x) !== propostaN) ?? null
          const { data } = await db.rpc('email_emitir_apolice', {
            p_usuario: usuarioId,
            p_apolice: apolice.id,
            p_numero: nulo(numero),
            p_data: dataSP(recebido),
          })
          if (data) {
            acoes.push(data as Record<string, unknown>)
            resumo.push(`Apólice${numero ? ` ${numero}` : ''} marcada como emitida.`)
          }
        } else if (!apolice) {
          situacao = 'pendente'
          resumo.push(
            'Apólice nova deste cliente: cadastre a apólice (o PDF já está nos documentos dele).',
          )
        }
        break
      }
      case 'endosso': {
        if (!apoliceId) {
          situacao = 'pendente'
          resumo.push('Endosso sem apólice identificada.')
          break
        }
        const { data } = await db.rpc('email_registrar_endosso', {
          p_usuario: usuarioId,
          p_apolice: apoliceId,
          p_numero: nulo(r.endossos[0]),
          p_tipo: r.tipoEndosso,
          p_data: dataSP(recebido),
          p_descricao: `Recebido por e-mail: ${assunto}`.slice(0, 2000),
        })
        if (data) {
          endossoId = data as string
          acoes.push({ tipo: 'endosso', id: endossoId })
          resumo.push(`Endosso${r.endossos[0] ? ` ${r.endossos[0]}` : ''} registrado na apólice.`)
        } else resumo.push('Endosso já estava registrado.')
        break
      }
      case 'sinistro': {
        if (!apoliceId && !sinistroId) {
          situacao = 'pendente'
          resumo.push('Sinistro sem apólice identificada.')
          break
        }
        const corpo = (msg.bodyPreview ?? '').trim().slice(0, 600)
        const { data } = await db.rpc('email_sinistro', {
          p_usuario: usuarioId,
          p_apolice: nulo(apoliceId),
          p_sinistro: nulo(sinistroId),
          p_numero: nulo(r.sinistros[0]),
          p_data: nulo(r.dataOcorrencia),
          p_texto: `E-mail de ${remetente}: ${assunto}${corpo ? `\n${corpo}` : ''}`.slice(0, 3000),
        })
        const acao = data as { tipo: string; id: string } | null
        if (acao) {
          acoes.push(acao)
          sinistroId = acao.id
          resumo.push(
            acao.tipo === 'sinistro_criado'
              ? 'Sinistro aberto na apólice.'
              : 'Andamento registrado no sinistro.',
          )
        }
        break
      }
      default:
        break
    }
  }

  // PDFs reconhecidos vão para os documentos do cliente (sem duplicar).
  if (clienteId) {
    let guardados = 0
    let repetidos = 0
    for (const pdf of pdfs) {
      const { data: existente } = await db.rpc('email_documento_por_hash', { p_hash: pdf.hash })
      if (existente) {
        repetidos++
        continue
      }
      const documentoId = randomUUID()
      const caminho = caminhoDocumento(clienteId, documentoId, 1, pdf.nome)
      const envio = await db.storage
        .from(BUCKET_DOCUMENTOS)
        .upload(caminho, pdf.bytes, { contentType: 'application/pdf', upsert: false })
      if (envio.error) continue
      const { error } = await db.rpc('email_registrar_documento', {
        p_usuario: usuarioId,
        p_documento: documentoId,
        p_cliente: clienteId,
        p_apolice: nulo(apolicePorPdf.get(pdf.hash) ?? apoliceId),
        p_endosso: nulo(endossoId),
        p_sinistro: nulo(sinistroId),
        p_tipo: TIPO_DOCUMENTO[categoria],
        p_nome: pdf.nome.replace(/\.pdf$/i, ''),
        p_caminho: caminho,
        p_nome_arquivo: pdf.nome,
        p_tamanho: pdf.bytes.length,
        p_hash: pdf.hash,
      })
      if (error) {
        await db.storage.from(BUCKET_DOCUMENTOS).remove([caminho])
        continue
      }
      acoes.push({ tipo: 'documento', id: documentoId })
      guardados++
    }
    if (guardados) resumo.push(`${guardados} PDF(s) guardado(s) nos documentos.`)
    if (repetidos) resumo.push(`${repetidos} PDF(s) já estavam guardados.`)
  }
  if (!resumo.length)
    resumo.push(categoria === 'cliente' ? 'E-mail do cliente registrado.' : 'E-mail registrado.')

  return {
    categoria,
    situacao,
    resumo: resumo.join(' '),
    acoes,
    clienteId,
    apoliceId: apoliceId ?? (apolicePorPdf.size === 1 ? [...apolicePorPdf.values()][0]! : null),
    sinistroId,
  }
}

/**
 * Lê os e-mails novos da caixa de entrada (delta) e processa os de seguro. Para quando o prazo
 * acaba (a rota tem 60 s) e continua de onde parou na próxima rodada.
 */
export async function processarEmails(
  usuarioId: string,
  token: string,
  conexao: { emails_desde: string | null; emails_delta_link: string | null },
  prazo: number,
): Promise<ResultadoEmails> {
  const db = criarClienteServico()
  const res: ResultadoEmails = { lidos: 0, reconhecidos: 0, feitos: 0, pendentes: 0 }
  const { data: ctxBruto } = await db.rpc('email_contexto')
  const ctx = { ...(ctxBruto as unknown as ContextoEmail), dominioInterno: DOMINIO_INTERNO }
  const [{ data: segs }, { data: ramos }] = await Promise.all([
    db.from('seguradoras').select('id, nome, razao_social, cnpj').eq('ativa', true),
    db.from('ramos').select('id, nome').eq('ativo', true),
  ])
  const leitura: ContextoLeitura = {
    seguradoras: segs ?? [],
    ramos: ramos ?? [],
    dominiosSeguradoras: ctx.seguradoras.flatMap((x) => x.dominios ?? []),
  }

  const desde = conexao.emails_desde ?? new Date().toISOString()
  let url =
    conexao.emails_delta_link ??
    `/me/mailFolders/inbox/messages/delta?${new URLSearchParams({
      $select:
        'id,subject,from,toRecipients,ccRecipients,receivedDateTime,hasAttachments,body,bodyPreview,webLink',
      $filter: `receivedDateTime ge ${new Date(desde).toISOString().replace(/\.\d+Z$/, 'Z')}`,
    })}`
  let proximo: string | null = null

  while (url && Date.now() < prazo) {
    let pagina: Pagina | null
    try {
      pagina = await graph<Pagina>(token, url, {
        cabecalhos: { Prefer: 'outlook.body-content-type="text", odata.maxpagesize=20' },
      })
    } catch (e) {
      if (e instanceof ErroMicrosoft && (e.status === 410 || e.codigo === 'SyncStateNotFound')) {
        await db
          .from('integracoes_outlook')
          .update({ emails_delta_link: null })
          .eq('usuario_id', usuarioId)
        return res
      }
      throw e
    }
    const mensagens = (pagina?.value ?? []).filter((m) => !m['@removed'] && m.receivedDateTime)
    const { data: vistos } = await db.rpc('email_ja_processado', {
      p_usuario: usuarioId,
      p_ids: mensagens.map((m) => m.id),
    })
    const jaVistos = new Set((vistos ?? []) as string[])
    let interrompido = false
    for (const msg of mensagens) {
      if (Date.now() >= prazo) {
        interrompido = true
        break
      }
      if (jaVistos.has(msg.id)) continue
      if (msg.receivedDateTime && msg.receivedDateTime < desde) continue
      res.lidos++
      const remetente = (msg.from?.emailAddress?.address ?? '').toLowerCase()
      const base = {
        remetente,
        assunto: msg.subject ?? '',
        corpo: msg.body?.content ?? msg.bodyPreview ?? '',
      }
      const previa = reconhecer({ ...base, textosPdf: [] }, ctx)
      if (!valeOlhar(previa) && !msg.hasAttachments) continue
      try {
        const pdfs =
          msg.hasAttachments && (valeOlhar(previa) || previa.interno)
            ? await baixarPdfs(token, msg.id)
            : []
        const r = reconhecer({ ...base, textosPdf: pdfs.map((p) => p.texto) }, ctx)
        if (!valeOlhar(r)) continue
        const { data: achados } = await db.rpc('email_achar', {
          p_apolices: r.apolices,
          p_sinistros: r.sinistros,
          p_documentos: r.documentos,
          p_placas: r.placas,
          p_seguradora: nulo(r.seguradoraId),
        })
        const bruto = (achados ?? {}) as Partial<Achados>
        const achou: Achados = {
          apolices: bruto.apolices ?? [],
          sinistros: bruto.sinistros ?? [],
          clientes: bruto.clientes ?? [],
        }
        const daCotacao = r.categoria === 'cotacao' || r.categoria === 'apolice_emitida'
        // Empresa que ainda não está no Bússola: vira prospect (Módulo 39).
        if (
          daCotacao &&
          (r.seguradoraId || r.interno) &&
          !achou.apolices.length &&
          !achou.sinistros.length &&
          !achou.clientes.length
        ) {
          const novo = await prospectDoEmail(db, usuarioId, remetente, msg.subject ?? '', r)
          if (novo) achou.clientes.push(novo)
        }
        const resultado = await agir(usuarioId, msg, r, pdfs, achou, leitura)
        if (!resultado) continue
        // Comissão citada no e-mail ou nos PDFs (cotação, proposta, efetivação): guardada para o
        // cadastro da apólice (Módulo 40).
        if (resultado.clienteId && (daCotacao || r.categoria === 'renovacao')) {
          const comissao = lerComissao([base.corpo, ...pdfs.map((x) => x.texto)].join('\n'))
          if (comissao)
            await db.rpc('email_registrar_comissao', {
              p_usuario: usuarioId,
              p_cliente: resultado.clienteId,
              p_percentual: comissao,
              p_assunto: msg.subject ?? '',
            })
        }
        // Prospect: abre ou avança a oportunidade em Prospecções.
        if (daCotacao && resultado.clienteId) {
          await db.rpc('email_oportunidade_prospect', {
            p_usuario: usuarioId,
            p_cliente: resultado.clienteId,
            p_etapa: etapaDoEmail(r.categoria, msg.subject ?? ''),
            p_remetente: remetente,
            p_titulo: (msg.subject ?? '').replace(/^\s*((re|res|fw|fwd|enc|rv)\s*:\s*)+/i, ''),
          })
        }
        // Fluxo do seguro (Módulo 41): marca a etapa que o e-mail comprova.
        if (resultado.clienteId) {
          const dominio = remetente.split('@')[1] ?? ''
          const etapa = etapaJornada({
            assunto: msg.subject ?? '',
            corpo: base.corpo,
            categoria: r.categoria,
            de: r.interno
              ? 'interno'
              : leitura.dominiosSeguradoras.some((d) => dominio === d || dominio.endsWith(`.${d}`))
                ? 'seguradora'
                : 'externo',
            paraCliente: enviadoAoSegurado(msg, leitura),
            anexos: pdfs.map((x) => x.nome),
          })
          if (etapa)
            await db.rpc('email_jornada_etapa', {
              p_usuario: usuarioId,
              p_cliente: resultado.clienteId,
              p_etapa: etapa,
              p_quando: msg.receivedDateTime ?? new Date().toISOString(),
              p_assunto: msg.subject ?? '',
              p_link: msg.webLink ?? '',
            })
        }
        res.reconhecidos++
        if (resultado.situacao === 'feito') res.feitos++
        else res.pendentes++
        await db.rpc('email_registrar', {
          p_usuario: usuarioId,
          p: {
            id_externo: msg.id,
            recebido_em: msg.receivedDateTime,
            remetente,
            assunto: msg.subject ?? '',
            link_outlook: msg.webLink ?? null,
            categoria: resultado.categoria,
            seguradora_id: r.seguradoraId,
            cliente_id: resultado.clienteId,
            apolice_id: resultado.apoliceId,
            sinistro_id: resultado.sinistroId,
            situacao: resultado.situacao,
            resumo: resultado.resumo,
            reconhecido: {
              apolices: r.apolicesTexto,
              sinistros: r.sinistros,
              endossos: r.endossos,
              placas: r.placas,
              documentos: r.documentos.length,
              // Em andamento (Módulo 35): o que foi tratado, em poucas linhas.
              ...(CATEGORIAS_ANDAMENTO.has(resultado.categoria)
                ? { trecho: trechoDoEmail(base.corpo) }
                : {}),
            },
            acoes: resultado.acoes,
          } as unknown as Json,
        })
      } catch (e) {
        if (e instanceof ErroMicrosoft && e.status === 401) throw e
        // Um e-mail com problema não trava os outros: fica registrado para conferência.
        await db.rpc('email_registrar', {
          p_usuario: usuarioId,
          p: {
            id_externo: msg.id,
            recebido_em: msg.receivedDateTime,
            remetente,
            assunto: msg.subject ?? '',
            link_outlook: msg.webLink ?? null,
            categoria: previa.categoria ?? 'outro',
            situacao: 'pendente',
            resumo: `Não consegui processar este e-mail (${e instanceof Error ? e.message.slice(0, 200) : 'erro'}). Confira no Outlook.`,
          } as unknown as Json,
        })
        res.pendentes++
      }
    }
    if (interrompido) {
      // Recomeça esta página na próxima rodada (os já processados são pulados).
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
    .update({
      emails_delta_link: proximo ?? conexao.emails_delta_link,
      emails_ultima_leitura: new Date().toISOString(),
    })
    .eq('usuario_id', usuarioId)
  return res
}
