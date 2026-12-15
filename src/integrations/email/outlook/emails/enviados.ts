import 'server-only'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { destinatariosExternos } from '@/features/faturamento/fatura-email'
import { ErroMicrosoft, graph } from '../microsoft'
import { trechoDoEmail } from '@/features/andamentos/trecho-email'
import { DOMINIO_INTERNO, enfileirarFatura, inicioDoMesSP, type MensagemFatura } from './faturas'
import { reconhecer, type ContextoEmail } from './reconhecer'
import { etapaJornada } from '@/features/jornada/etapas'

/** Categorias que viram caso em andamento (Módulo 26). */
const CATEGORIAS_ANDAMENTO = new Set(['endosso', 'renovacao', 'cotacao', 'sinistro'])

type Enviada = MensagemFatura
type Pagina = { value?: Enviada[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string }

export type ResultadoEnviados = { lidos: number; faturas: number; andamentos: number }

/**
 * Lê os itens ENVIADOS (delta próprio): marca as faturas enviadas aos clientes (Módulo 25) e
 * registra endossos, renovações, cotações e sinistros nos casos em andamento (Módulo 26).
 * Do texto, guarda só um trecho curto do que foi tratado (Módulo 35). Para quando o prazo acaba e
 * continua de onde parou na próxima rodada.
 */
export async function processarEnviados(
  usuarioId: string,
  token: string,
  deltaLink: string | null,
  prazo: number,
): Promise<ResultadoEnviados> {
  const db = criarClienteServico()
  const res: ResultadoEnviados = { lidos: 0, faturas: 0, andamentos: 0 }
  const { data: ctxBruto } = await db.rpc('email_contexto')
  const ctx = { ...(ctxBruto as unknown as ContextoEmail), dominioInterno: DOMINIO_INTERNO }
  let url =
    deltaLink ??
    `/me/mailFolders/sentitems/messages/delta?${new URLSearchParams({
      $select:
        'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,body,bodyPreview,webLink',
      $filter: `receivedDateTime ge ${inicioDoMesSP()}`,
    })}`
  let proximo: string | null = null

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
          .update({ enviados_delta_link: null })
          .eq('usuario_id', usuarioId)
        return res
      }
      throw e
    }
    let interrompido = false
    for (const msg of pagina?.value ?? []) {
      if (Date.now() >= prazo) {
        interrompido = true
        break
      }
      if (msg['@removed']) continue
      const destinatarios = [...(msg.toRecipients ?? []), ...(msg.ccRecipients ?? [])]
      const para = destinatariosExternos(
        destinatarios.map((r) => r.emailAddress?.address),
        DOMINIO_INTERNO,
      )
      if (para.length === 0) continue
      res.lidos++
      const assunto = (msg.subject ?? '').trim()
      const corpo = msg.body?.content ?? msg.bodyPreview ?? ''
      const quando = msg.sentDateTime ?? msg.receivedDateTime ?? new Date().toISOString()

      // Em andamento (Módulo 26): endosso, renovação, cotação ou sinistro enviado.
      const r = reconhecer({ remetente: para[0]!, assunto, corpo, textosPdf: [] }, ctx)
      if (r.categoria && CATEGORIAS_ANDAMENTO.has(r.categoria)) {
        // Fluxo do seguro (Módulo 41): etapa que o e-mail enviado comprova.
        const doms = ctx.seguradoras.flatMap((x) => x.dominios ?? [])
        const jornada = etapaJornada({
          assunto,
          corpo,
          categoria: r.categoria,
          de: 'interno',
          paraCliente: para.some((e) => {
            const d = e.split('@')[1] ?? ''
            return !!d && !doms.some((x) => d === x || d.endsWith(`.${x}`))
          }),
          anexos: [],
        })
        const nomes = destinatarios
          .filter((d) => para.includes((d.emailAddress?.address ?? '').toLowerCase()))
          .map((d) => d.emailAddress?.name || d.emailAddress?.address)
          .filter(Boolean)
        const { data: caso } = await db.rpc('andamento_registrar_enviado', {
          p_usuario: usuarioId,
          p: {
            categoria: r.categoria,
            destinatarios: para,
            pessoa: `Para: ${nomes.join(', ')}`.slice(0, 300),
            apolices: r.apolices,
            sinistros: r.sinistros,
            documentos: r.documentos,
            quando,
            assunto: assunto || '(sem assunto)',
            trecho: trechoDoEmail(corpo),
            id_externo: msg.id,
            jornada: jornada ?? '',
            link: msg.webLink ?? '',
          },
        })
        if (caso) res.andamentos++
      }

      // Faturamento (Módulo 25.3): só entra na fila; a rotina /api/rotinas/faturas lê o PDF.
      if (await enfileirarFatura(db, usuarioId, msg, 'enviados')) res.faturas++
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
    .update({ enviados_delta_link: proximo ?? deltaLink })
    .eq('usuario_id', usuarioId)
  return res
}
