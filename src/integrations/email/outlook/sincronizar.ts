import 'server-only'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import {
  CAMPOS_DA_SERIE,
  completarComSerie,
  deEventoGraph,
  idParaCompletar,
  janelaSincronizacao,
  paraEventoGraph,
  type CompromissoSinc,
  type EventoGraph,
} from './conversao'
import { processarEnviados, type ResultadoEnviados } from './emails/enviados'
import { processarFaturasEntrada } from './emails/faturas'
import { processarEmails, type ResultadoEmails } from './emails/processar'
import { preencherTrechos } from './emails/trechos'
import { ErroMicrosoft, graph, podeLerEmails } from './microsoft'
import { tokensDoUsuario } from './token'

export type ResultadoSinc = {
  enviados: number
  apagados: number
  recebidos: Record<string, number>
  emails?: ResultadoEmails
  faturas?: ResultadoEnviados
  faturasEntrada?: number
  trechos?: number
  erro?: string
}

type Pagina = { value?: EventoGraph[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string }
type EventoCriado = { id: string; lastModifiedDateTime?: string }

const hojeSP = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

/** Erro que pede novo login (token revogado, senha trocada, app removido). */
const precisaReconectar = (e: unknown) =>
  e instanceof ErroMicrosoft &&
  (e.codigo === 'invalid_grant' || e.codigo === 'interaction_required' || e.status === 401)

/**
 * Sincroniza o calendário de um usuário: primeiro envia o que mudou na Bússola (criar, alterar,
 * cancelar, excluir), depois recebe o que mudou no Outlook (delta). Usa a chave secreta: só para
 * rotinas do sistema, nunca para a IA.
 */
export async function sincronizarUsuario(
  usuarioId: string,
  prazo = Date.now() + 50_000,
): Promise<ResultadoSinc> {
  const db = criarClienteServico()
  const resultado: ResultadoSinc = { enviados: 0, apagados: 0, recebidos: {} }
  const { data: conexao } = await db
    .from('integracoes_outlook')
    .select(
      'usuario_id, delta_link, janela_inicio, janela_fim, ativo, emails_ativo, emails_desde, emails_delta_link, enviados_delta_link, faturas_entrada_delta_link',
    )
    .eq('usuario_id', usuarioId)
    .maybeSingle()
  if (!conexao?.ativo) return { ...resultado, erro: 'Outlook não conectado.' }

  try {
    const tokens = await tokensDoUsuario(db, usuarioId)
    const token = tokens.access_token
    // Leitura de e-mails liga sozinha quando a TI concede Mail.Read (a partir de agora, sem o passado).
    let emails = conexao.emails_ativo
      ? { desde: conexao.emails_desde, delta: conexao.emails_delta_link }
      : null
    if (!conexao.emails_ativo && podeLerEmails(tokens)) {
      const desde = new Date().toISOString()
      await db
        .from('integracoes_outlook')
        .update({ emails_ativo: true, emails_desde: desde, emails_delta_link: null })
        .eq('usuario_id', usuarioId)
      emails = { desde, delta: null }
    }

    // 1) Exclusões feitas na Bússola.
    const { data: exclusoes } = await db
      .from('outlook_exclusoes')
      .select('id, id_externo')
      .eq('usuario_id', usuarioId)
      .limit(100)
    for (const x of exclusoes ?? []) {
      await graph(token, `/me/events/${encodeURIComponent(x.id_externo)}`, {
        method: 'DELETE',
      }).catch((e) => {
        if (!(e instanceof ErroMicrosoft && e.status === 404)) throw e
      })
      await db.from('outlook_exclusoes').delete().eq('id', x.id)
      resultado.apagados++
    }

    // 2) Compromissos criados/alterados/cancelados na Bússola.
    const { data: pendentes } = await db.rpc('outlook_pendentes', { p_usuario: usuarioId })
    for (const c of (pendentes ?? []) as CompromissoSinc[]) {
      if (c.cancelado) {
        if (c.id_externo) {
          await graph(token, `/me/events/${encodeURIComponent(c.id_externo)}`, {
            method: 'DELETE',
          }).catch((e) => {
            if (!(e instanceof ErroMicrosoft && e.status === 404)) throw e
          })
          resultado.apagados++
        }
        await db.rpc('outlook_marcar', { p_id: c.id, p_externo: null, p_modificado: null })
        continue
      }
      const corpo = paraEventoGraph(c)
      let evento: EventoCriado | null = null
      if (c.id_externo) {
        evento = await graph<EventoCriado>(
          token,
          `/me/events/${encodeURIComponent(c.id_externo)}`,
          {
            method: 'PATCH',
            corpo,
          },
        ).catch((e) => {
          if (e instanceof ErroMicrosoft && e.status === 404) return null // apagado no Outlook: recria
          throw e
        })
      }
      if (!evento)
        evento = await graph<EventoCriado>(token, '/me/events', { method: 'POST', corpo })
      if (evento) {
        await db.rpc('outlook_marcar', {
          p_id: c.id,
          p_externo: evento.id,
          p_modificado: evento.lastModifiedDateTime ?? null,
        })
        resultado.enviados++
      }
    }

    // 3) Mudanças no Outlook (delta da janela acompanhada).
    const janela = janelaSincronizacao(hojeSP(), {
      inicio: conexao.janela_inicio,
      fim: conexao.janela_fim,
    })
    let url =
      !janela.nova && conexao.delta_link
        ? conexao.delta_link
        : `/me/calendarView/delta?${new URLSearchParams({
            startDateTime: `${janela.inicio}T00:00:00Z`,
            endDateTime: `${janela.fim}T23:59:59Z`,
          })}`
    let deltaLink: string | null = null
    // Ocorrências de série chegam sem assunto: busca a série uma vez por rodada e completa.
    const series = new Map<string, Partial<EventoGraph> | null>()
    const completar = async (e: EventoGraph) => {
      const id = idParaCompletar(e)
      if (!id) return e
      if (!series.has(id)) {
        try {
          series.set(
            id,
            await graph<Partial<EventoGraph>>(
              token,
              `/me/events/${encodeURIComponent(id)}?$select=${CAMPOS_DA_SERIE.join(',')}`,
            ),
          )
        } catch {
          series.set(id, null)
        }
      }
      return completarComSerie(e, series.get(id) ?? null)
    }
    for (let paginas = 0; url && paginas < 50; paginas++) {
      let pagina: Pagina | null
      try {
        pagina = await graph<Pagina>(token, url, {
          cabecalhos: { Prefer: 'outlook.timezone="UTC", odata.maxpagesize=50' },
        })
      } catch (e) {
        // Link de delta vencido: recomeça a janela na próxima rodada.
        if (e instanceof ErroMicrosoft && (e.status === 410 || e.codigo === 'SyncStateNotFound')) {
          await db
            .from('integracoes_outlook')
            .update({ delta_link: null, janela_fim: null })
            .eq('usuario_id', usuarioId)
          return resultado
        }
        throw e
      }
      for (const e of pagina?.value ?? []) {
        const { data: acao } = await db.rpc('outlook_aplicar_evento', {
          p_usuario: usuarioId,
          p: deEventoGraph(await completar(e)),
        })
        const chave = String(acao ?? 'erro')
        resultado.recebidos[chave] = (resultado.recebidos[chave] ?? 0) + 1
      }
      deltaLink = pagina?.['@odata.deltaLink'] ?? deltaLink
      url = pagina?.['@odata.nextLink'] ?? ''
    }

    await db
      .from('integracoes_outlook')
      .update({
        delta_link: deltaLink ?? conexao.delta_link,
        janela_inicio: janela.inicio,
        janela_fim: janela.fim,
        ultima_sincronizacao: new Date().toISOString(),
        ultimo_erro: null,
      })
      .eq('usuario_id', usuarioId)

    // 4) Itens enviados (faturas e casos em andamento) e caixa de entrada só para faturas. As
    // faturas só entram na fila aqui (sem baixar nada); a rotina /api/rotinas/faturas lê os PDFs.
    if (emails && podeLerEmails(tokens) && Date.now() < prazo) {
      resultado.faturas = await processarEnviados(
        usuarioId,
        token,
        conexao.enviados_delta_link,
        Math.min(prazo, Date.now() + 12_000),
      )
      // Faturas que a Central de Relacionamento manda aos clientes com a equipe em cópia (25.1).
      if (Date.now() < prazo) {
        resultado.faturasEntrada = await processarFaturasEntrada(
          usuarioId,
          token,
          conexao.faturas_entrada_delta_link,
          Math.min(prazo, Date.now() + 12_000),
        )
      }
    }

    // 5) E-mails recebidos (Módulo 13.1), no tempo que sobrar.
    if (emails && podeLerEmails(tokens) && Date.now() < prazo) {
      resultado.emails = await processarEmails(
        usuarioId,
        token,
        { emails_desde: emails.desde, emails_delta_link: emails.delta },
        prazo,
      )
    }

    // 6) Histórico do Em andamento: trecho dos e-mails antigos (Módulo 35), no tempo que sobrar.
    if (emails && podeLerEmails(tokens) && Date.now() < prazo - 5_000) {
      resultado.trechos = await preencherTrechos(usuarioId, token, prazo - 3_000)
    }
    return resultado
  } catch (e) {
    const mensagem = precisaReconectar(e)
      ? 'A conexão com o Outlook expirou. Conecte de novo em Configurações.'
      : e instanceof Error
        ? e.message.slice(0, 900)
        : 'Erro desconhecido.'
    await db
      .from('integracoes_outlook')
      .update({ ultimo_erro: mensagem, ...(precisaReconectar(e) ? { ativo: false } : {}) })
      .eq('usuario_id', usuarioId)
    return { ...resultado, erro: mensagem }
  }
}

/** Sincroniza todos os usuários conectados (rotina das 15 em 15 minutos). */
export async function sincronizarTodos(prazo = Date.now() + 50_000) {
  const db = criarClienteServico()
  // Quem leu e-mails há mais tempo vai primeiro (todos têm vez quando a rodada não dá para todos).
  const { data } = await db
    .from('integracoes_outlook')
    .select('usuario_id')
    .eq('ativo', true)
    .order('emails_ultima_leitura', { ascending: true, nullsFirst: true })
  const resultados: Record<string, ResultadoSinc> = {}
  for (const c of data ?? []) {
    if (Date.now() >= prazo) break
    resultados[c.usuario_id] = await sincronizarUsuario(c.usuario_id, prazo)
  }
  return resultados
}

/** Depois de salvar um compromisso: sincroniza o dono, se ele tiver o Outlook conectado. */
export async function sincronizarSeConectado(usuarioId: string) {
  const db = criarClienteServico()
  const { data } = await db
    .from('integracoes_outlook')
    .select('ativo')
    .eq('usuario_id', usuarioId)
    .maybeSingle()
  // Prazo curto: aqui importa levar o compromisso ao Outlook; os e-mails seguem na rodada de 15 min.
  if (data?.ativo) await sincronizarUsuario(usuarioId, Date.now() + 5_000)
}
