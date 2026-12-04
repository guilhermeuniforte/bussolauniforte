// Função de borda "enviar-push" (Supabase Edge Functions, Deno).
//
// Chamada pelo pg_cron a cada 15 minutos (public.disparar_envio_push) e pelo botão
// "enviar notificação de teste". Só aceita quem manda o segredo da rotina (guardado no Vault).
//
// 1. Lê do Vault o segredo e as chaves VAPID (cria as chaves na primeira vez).
// 2. public.push_preparar() devolve as mensagens já filtradas (usuário ativo, preferências,
//    horário de silêncio) e agrupadas (resumo quando há mais de 3 avisos).
// 3. Envia para cada aparelho do usuário; aparelho que não existe mais (404/410) é removido.
// 4. public.push_concluir() marca o que saiu. Falha passageira fica pendente para a próxima rodada.
//
// O texto mostra só o mínimo (aparece na tela bloqueada): sem CPF, sem valores, sem nome de cliente.

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

type Mensagem = { usuario_id: string; ids: string[]; titulo: string; link: string; tag: string }
type Inscricao = { usuario_id: string; endpoint: string; p256dh: string; auth: string }
type Config = { segredo: string | null; vapid_publica: string | null; vapid_privada: string | null }

const CONTATO = 'mailto:guilherme@uniforteseguros.com.br'

function iguais(a: string, b: string) {
  if (a.length !== b.length) return false
  let diferenca = 0
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diferenca === 0
}

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return resposta({ erro: 'Método não permitido.' }, 405)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  const { data: config, error: erroConfig } = await supabase.rpc('push_configuracao')
  const cfg = config as Config | null
  if (erroConfig || !cfg?.segredo) return resposta({ erro: 'Configuração indisponível.' }, 500)
  if (!iguais(req.headers.get('x-rotina-segredo') ?? '', cfg.segredo)) {
    return resposta({ erro: 'Não autorizado.' }, 401)
  }

  let publica = cfg.vapid_publica
  let privada = cfg.vapid_privada
  if (!publica || !privada) {
    const chaves = webpush.generateVAPIDKeys()
    await supabase.rpc('push_salvar_chaves', {
      p_publica: chaves.publicKey,
      p_privada: chaves.privateKey,
    })
    const { data: novo } = await supabase.rpc('push_configuracao')
    publica = (novo as Config).vapid_publica
    privada = (novo as Config).vapid_privada
  }
  if (!publica || !privada) return resposta({ erro: 'Chaves indisponíveis.' }, 500)
  webpush.setVapidDetails(CONTATO, publica, privada)

  const { data: lote, error: erroLote } = await supabase.rpc('push_preparar')
  if (erroLote) return resposta({ erro: 'Falha ao preparar o envio.' }, 500)
  const mensagens = ((lote as { mensagens: Mensagem[] }).mensagens ?? []) as Mensagem[]
  const inscricoes = ((lote as { inscricoes: Inscricao[] }).inscricoes ?? []) as Inscricao[]

  const enviadas: string[] = []
  const semAparelho: string[] = []
  const invalidos = new Set<string>()

  for (const m of mensagens) {
    const aparelhos = inscricoes.filter(
      (i) => i.usuario_id === m.usuario_id && !invalidos.has(i.endpoint),
    )
    let entregue = false
    let passageira = false
    const carga = JSON.stringify({
      titulo: 'Bússola',
      mensagem: m.titulo,
      link: m.link,
      tag: m.tag,
    })
    for (const a of aparelhos) {
      try {
        await webpush.sendNotification(
          { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          carga,
          { TTL: 60 * 60 * 12, urgency: 'normal', timeout: 10000 },
        )
        entregue = true
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) invalidos.add(a.endpoint)
        else passageira = true
      }
    }
    if (entregue) enviadas.push(...m.ids)
    else if (!passageira) semAparelho.push(...m.ids)
  }

  await supabase.rpc('push_concluir', {
    p_enviadas: enviadas,
    p_sem_aparelho: semAparelho,
    p_endpoints_invalidos: [...invalidos],
  })

  return resposta({
    mensagens: mensagens.length,
    enviadas: enviadas.length,
    aparelhos_removidos: invalidos.size,
  })
})
