import 'server-only'
import { headers } from 'next/headers'

/** Endereço do sistema na requisição atual (produção, preview ou local), para montar links. */
export async function origemDaRequisicao() {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const protocolo =
    h.get('x-forwarded-proto') ??
    (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')
  return `${protocolo}://${host}`
}
