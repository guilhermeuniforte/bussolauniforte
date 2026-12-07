import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { envServidor } from '@/lib/env'

/** Permissões pedidas no login (delegadas): calendário e leitura dos e-mails (Módulo 13.1). */
export const ESCOPOS = 'offline_access User.Read Calendars.ReadWrite Mail.Read'
/** Cookie temporário (10 min) com o estado e o verificador PKCE do login. */
export const COOKIE_OUTLOOK = 'bussola_outlook_login'
const GRAPH = 'https://graph.microsoft.com/v1.0'

const base64url = (b: Buffer) => b.toString('base64url')

export function gerarPkce() {
  const verificador = base64url(randomBytes(32))
  const desafio = base64url(createHash('sha256').update(verificador).digest())
  return { verificador, desafio, estado: base64url(randomBytes(24)) }
}

function urlLogin(caminho: string) {
  return `https://login.microsoftonline.com/${encodeURIComponent(envServidor('MICROSOFT_TENANT_ID'))}/oauth2/v2.0/${caminho}`
}

export function urlAutorizacao(p: {
  estado: string
  desafio: string
  retorno: string
  email?: string
}) {
  const q = new URLSearchParams({
    client_id: envServidor('MICROSOFT_CLIENT_ID'),
    response_type: 'code',
    redirect_uri: p.retorno,
    response_mode: 'query',
    scope: ESCOPOS,
    state: p.estado,
    code_challenge: p.desafio,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  if (p.email) q.set('login_hint', p.email)
  return `${urlLogin('authorize')}?${q}`
}

export type Tokens = {
  access_token: string
  refresh_token?: string
  expires_in: number
  scope?: string
}

/** O token permite ler e-mails? (a TI precisa ter concedido Mail.Read) */
export const podeLerEmails = (t: Tokens) => /(^|\s|\/)Mail\.Read(\s|$)/i.test(t.scope ?? '')

export class ErroMicrosoft extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly codigo?: string,
  ) {
    super(message)
  }
}

async function pedirToken(corpo: Record<string, string>): Promise<Tokens> {
  const r = await fetch(urlLogin('token'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: envServidor('MICROSOFT_CLIENT_ID'),
      client_secret: envServidor('MICROSOFT_CLIENT_SECRET'),
      scope: ESCOPOS,
      ...corpo,
    }),
    cache: 'no-store',
  })
  const json = (await r.json().catch(() => ({}))) as Tokens & {
    error?: string
    error_description?: string
  }
  if (!r.ok || !json.access_token) {
    throw new ErroMicrosoft(
      json.error_description?.split('\r\n')[0] ?? 'Falha no login da Microsoft.',
      r.status,
      json.error,
    )
  }
  return json
}

export const trocarCodigo = (codigo: string, verificador: string, retorno: string) =>
  pedirToken({
    grant_type: 'authorization_code',
    code: codigo,
    redirect_uri: retorno,
    code_verifier: verificador,
  })

export const renovarToken = (refreshToken: string) =>
  pedirToken({ grant_type: 'refresh_token', refresh_token: refreshToken })

/** Chamada ao Microsoft Graph. `url` pode ser caminho (/me/events) ou link completo (nextLink/deltaLink). */
export async function graph<T>(
  token: string,
  url: string,
  init: { method?: string; corpo?: unknown; cabecalhos?: Record<string, string> } = {},
): Promise<T | null> {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await fetch(url.startsWith('http') ? url : `${GRAPH}${url}`, {
      method: init.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.corpo ? { 'Content-Type': 'application/json' } : {}),
        ...init.cabecalhos,
      },
      body: init.corpo ? JSON.stringify(init.corpo) : undefined,
      cache: 'no-store',
    })
    if (r.status === 429 || r.status === 503) {
      const espera = Math.min(10, Number(r.headers.get('retry-after')) || 2 ** tentativa)
      await new Promise((ok) => setTimeout(ok, espera * 1000))
      continue
    }
    if (r.status === 204) return null
    const json = (await r.json().catch(() => null)) as
      (T & { error?: { code?: string; message?: string } }) | null
    if (!r.ok) {
      throw new ErroMicrosoft(
        json?.error?.message ?? `Erro ${r.status} no Outlook.`,
        r.status,
        json?.error?.code,
      )
    }
    return json
  }
  throw new ErroMicrosoft('O Outlook está ocupado. Tente de novo em alguns minutos.', 429)
}

/** Conteúdo binário (anexos) do Microsoft Graph. */
export async function graphBytes(token: string, caminho: string): Promise<Buffer | null> {
  const r = await fetch(`${GRAPH}${caminho}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (r.status === 404) return null
  if (!r.ok) throw new ErroMicrosoft(`Erro ${r.status} ao baixar anexo.`, r.status)
  return Buffer.from(await r.arrayBuffer())
}
