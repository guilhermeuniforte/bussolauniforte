'use client'

import { criarClienteNavegador } from '@/lib/supabase/cliente-navegador'
import { prepararEnvio } from './acoes'
import { BUCKET_AVATARES, BUCKET_DOCUMENTOS } from './index'

/**
 * Envio direto do navegador. Com o R2 (Módulo 47), o servidor confere a permissão e devolve um link
 * temporário de envio; sem ele, vai ao Supabase Storage com a sessão do usuário (as políticas do
 * bucket conferem). O arquivo não passa pelo servidor da Vercel (limite de 4,5 MB por requisição).
 * Devolve o caminho gravado (no R2 ele começa com "r2/") para registrar o documento.
 */
export async function enviarArquivo(
  caminhoBase: string,
  arquivo: Blob,
  tipoMime: string,
): Promise<{ erro: string | null; caminho: string }> {
  const prep = await prepararEnvio(caminhoBase, arquivo.size)
  if ('erro' in prep) return { erro: prep.erro, caminho: caminhoBase }
  if (prep.url) {
    try {
      const r = await fetch(prep.url, {
        method: 'PUT',
        body: new Blob([arquivo], { type: tipoMime }),
        headers: { 'content-type': tipoMime },
      })
      return { erro: r.ok ? null : `Falha no envio (${r.status}).`, caminho: prep.caminho }
    } catch {
      return { erro: 'Falha no envio.', caminho: prep.caminho }
    }
  }
  const supabase = criarClienteNavegador()
  const { error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS)
    .upload(caminhoBase, new Blob([arquivo], { type: tipoMime }), {
      contentType: tipoMime,
      upsert: false,
      cacheControl: '3600',
    })
  return { erro: error ? error.message : null, caminho: caminhoBase }
}

/** SHA-256 do conteúdo, para detectar arquivo repetido. */
export async function calcularHash(arquivo: Blob): Promise<string> {
  const buffer = await arquivo.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Fotos grandes (JPG/PNG/WebP) são reduzidas para no máximo 2560 px antes do envio. */
export async function reduzirImagem(arquivo: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(arquivo.type) || arquivo.size < 1.5 * 1024 * 1024)
    return arquivo
  try {
    const bitmap = await createImageBitmap(arquivo)
    const escala = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height))
    if (escala === 1 && arquivo.type !== 'image/png') return arquivo
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * escala)
    canvas.height = Math.round(bitmap.height * escala)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85))
    return blob && blob.size < arquivo.size ? blob : arquivo
  } catch {
    return arquivo
  }
}

/** Foto do perfil: grava na pasta da própria pessoa (a política do bucket confere). */
export async function enviarAvatar(caminho: string, foto: Blob): Promise<string | null> {
  const supabase = criarClienteNavegador()
  const { error } = await supabase.storage
    .from(BUCKET_AVATARES)
    .upload(caminho, foto, { contentType: 'image/jpeg', upsert: true, cacheControl: '86400' })
  return error ? error.message : null
}

export async function apagarAvatar(caminho: string) {
  const supabase = criarClienteNavegador()
  await supabase.storage.from(BUCKET_AVATARES).remove([caminho])
}
