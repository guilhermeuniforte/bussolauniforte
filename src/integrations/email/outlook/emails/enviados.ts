import 'server-only'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import {
  destinatariosExternos,
  numerosNoTexto,
  pareceFatura,
} from '@/features/faturamento/fatura-email'
import { ErroMicrosoft, graph } from '../microsoft'

const DOMINIO_INTERNO = 'uniforteseguros.com.br'

type Endereco = { emailAddress?: { address?: string; name?: string } }
type Enviada = {
  id: string
  '@removed'?: unknown
  subject?: string | null
  toRecipients?: Endereco[]
  ccRecipients?: Endereco[]
  receivedDateTime?: string
  sentDateTime?: string
  hasAttachments?: boolean
  bodyPreview?: string
}
type Pagina = { value?: Enviada[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string }
type Anexo = { id: string; name: string; contentType?: string; size: number; isInline?: boolean }

export type ResultadoEnviados = { lidos: number; faturas: number }

/** 1º dia do mês corrente (fuso de São Paulo), para a primeira leitura pegar as faturas do mês. */
function inicioDoMesSP() {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  )
  return `${hoje.slice(0, 7)}-01T03:00:00Z`
}

/**
 * Lê os itens ENVIADOS (delta próprio) e marca as faturas enviadas aos clientes (Módulo 25).
 * Guarda só o assunto do e-mail na fatura; o texto não é gravado. Para quando o prazo acaba e
 * continua de onde parou na próxima rodada.
 */
export async function processarEnviados(
  usuarioId: string,
  token: string,
  deltaLink: string | null,
  prazo: number,
): Promise<ResultadoEnviados> {
  const db = criarClienteServico()
  const res: ResultadoEnviados = { lidos: 0, faturas: 0 }
  let url =
    deltaLink ??
    `/me/mailFolders/sentitems/messages/delta?${new URLSearchParams({
      $select:
        'id,subject,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,bodyPreview',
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
      if (msg['@removed'] || !msg.hasAttachments) continue
      res.lidos++
      const para = destinatariosExternos(
        [...(msg.toRecipients ?? []), ...(msg.ccRecipients ?? [])].map(
          (r) => r.emailAddress?.address,
        ),
        DOMINIO_INTERNO,
      )
      if (para.length === 0) continue
      const lista = await graph<{ value: Anexo[] }>(
        token,
        `/me/messages/${encodeURIComponent(msg.id)}/attachments?$select=id,name,contentType,size,isInline`,
      ).catch(() => null)
      const anexos = lista?.value ?? []
      const assunto = (msg.subject ?? '').trim()
      const corpo = msg.bodyPreview ?? ''
      if (!pareceFatura({ assunto, corpo, anexos })) continue
      const { data } = await db.rpc('fatura_registrar_email', {
        p_usuario: usuarioId,
        p_destinatarios: para,
        p_numeros: numerosNoTexto(assunto, corpo, ...anexos.map((a) => a.name)),
        p_enviado_em: msg.sentDateTime ?? msg.receivedDateTime ?? new Date().toISOString(),
        p_assunto: assunto || '(sem assunto)',
      })
      res.faturas += Number(data ?? 0)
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
