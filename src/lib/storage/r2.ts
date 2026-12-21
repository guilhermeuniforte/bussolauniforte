import 'server-only'
import { AwsClient } from 'aws4fetch'

/**
 * Cloudflare R2 (Módulo 47, D186): 10 GB grátis, compatível com S3. As chaves ficam só no servidor
 * (variáveis da Vercel); o navegador recebe apenas links temporários. Sem as variáveis, tudo
 * continua no Supabase Storage.
 */
type ConfigR2 = { cliente: AwsClient; base: string }

export function configR2(): ConfigR2 | null {
  const conta = process.env.R2_ACCOUNT_ID
  const chave = process.env.R2_ACCESS_KEY_ID
  const segredo = process.env.R2_SECRET_ACCESS_KEY
  const bucket = process.env.R2_BUCKET
  if (!conta || !chave || !segredo || !bucket) return null
  return {
    cliente: new AwsClient({
      accessKeyId: chave,
      secretAccessKey: segredo,
      service: 's3',
      region: 'auto',
    }),
    base: `https://${conta}.r2.cloudflarestorage.com/${bucket}/`,
  }
}

const endereco = (c: ConfigR2, chave: string) =>
  new URL(c.base + chave.split('/').map(encodeURIComponent).join('/'))

async function assinar(c: ConfigR2, url: URL, metodo: 'GET' | 'PUT', segundos: number) {
  url.searchParams.set('X-Amz-Expires', String(Math.min(Math.max(segundos, 60), 604800)))
  const req = await c.cliente.sign(new Request(url, { method: metodo }), {
    aws: { signQuery: true },
  })
  return req.url
}

/** Link temporário para o navegador enviar o arquivo direto ao R2 (PUT). */
export async function urlEnvioR2(chave: string, segundos = 600) {
  const c = configR2()
  return c ? assinar(c, endereco(c, chave), 'PUT', segundos) : null
}

/** Link temporário de leitura; `baixarComo` força o download com esse nome. */
export async function urlLeituraR2(chave: string, segundos: number, baixarComo?: string) {
  const c = configR2()
  if (!c) return null
  const url = endereco(c, chave)
  if (baixarComo)
    url.searchParams.set(
      'response-content-disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(baixarComo)}`,
    )
  return assinar(c, url, 'GET', segundos)
}

/** Envio feito pelo próprio servidor (anexos que chegam por e-mail). */
export async function enviarR2(chave: string, bytes: Uint8Array, tipo: string) {
  const c = configR2()
  if (!c) return false
  const r = await c.cliente.fetch(endereco(c, chave).toString(), {
    method: 'PUT',
    body: new Blob([bytes as BlobPart], { type: tipo }),
    headers: { 'content-type': tipo },
  })
  return r.ok
}

export async function removerR2(chaves: string[]) {
  const c = configR2()
  if (!c) return
  await Promise.all(
    chaves.map((k) =>
      c.cliente.fetch(endereco(c, k).toString(), { method: 'DELETE' }).catch(() => null),
    ),
  )
}
