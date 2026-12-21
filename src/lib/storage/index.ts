/**
 * Camada de armazenamento de arquivos.
 *
 * Todo acesso a arquivos passa por aqui (e por ./navegador e ./servidor), nunca direto pelo SDK.
 * Supabase Storage (bucket privado "documentos", 1 GB grátis) para os arquivos antigos e
 * Cloudflare R2 (10 GB grátis, Módulo 47) para os novos, quando as variáveis R2_* existem.
 * O caminho de um arquivo no R2 começa com "r2/".
 */

export const BUCKET_DOCUMENTOS = 'documentos'
/** Fotos do perfil (Módulo 29A): <usuario_id>/foto-<data>.jpg, até 512 KB. */
export const BUCKET_AVATARES = 'avatares'
export const VALIDADE_AVATAR = 24 * 3600
export const LIMITE_ARQUIVO = 20 * 1024 * 1024 // 20 MB
export const LIMITE_GRATIS = 1024 * 1024 * 1024 // 1 GB do Supabase Free
export const LIMITE_GRATIS_R2 = 10 * 1024 * 1024 * 1024 // 10 GB do Cloudflare R2
export const PREFIXO_R2 = 'r2/'
export const ESPACO_ESGOTADO =
  'O espaço de arquivos chegou a 99% do limite grátis. Nenhum arquivo novo pode ser guardado; avise o administrador.'
export const ehR2 = (caminho: string) => caminho.startsWith(PREFIXO_R2)

/** Validade das URLs: abrir no sistema (10 min) e links para o cliente. */
export const VALIDADE_VER = 10 * 60
export const VALIDADES_LINK = { '1h': 3600, '24h': 86400, '7d': 604800 } as const
export type ValidadeLink = keyof typeof VALIDADES_LINK

export type UrlAssinada = { url: string; expiraEm: Date }

const EXTENSOES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  doc: 'application/msword',
  xls: 'application/vnd.ms-excel',
}
export const ACEITOS = Object.keys(EXTENSOES)
  .map((e) => `.${e}`)
  .join(',')

export function extensao(nomeArquivo: string) {
  const m = /\.([a-z0-9]+)$/i.exec(nomeArquivo)
  return m ? m[1].toLowerCase() : ''
}

/** Tipo do arquivo pelo navegador ou, se vier vazio (ex.: HEIC), pela extensão. */
export function tipoMime(nomeArquivo: string, mimeNavegador?: string) {
  const ext = extensao(nomeArquivo)
  if (mimeNavegador && Object.values(EXTENSOES).includes(mimeNavegador)) return mimeNavegador
  return EXTENSOES[ext] ?? ''
}

export function arquivoAceito(nomeArquivo: string, mimeNavegador?: string) {
  return tipoMime(nomeArquivo, mimeNavegador) !== ''
}

/** clientes/<cliente_id>/<documento_id>/v<versão>.<ext> */
export function caminhoDocumento(
  clienteId: string,
  documentoId: string,
  versao: number,
  nomeArquivo: string,
) {
  const ext = extensao(nomeArquivo) || 'bin'
  return `clientes/${clienteId}/${documentoId}/v${versao}.${ext}`
}

export const podeVisualizar = (mime: string | null | undefined) =>
  !!mime && (mime === 'application/pdf' || ['image/jpeg', 'image/png', 'image/webp'].includes(mime))

export function tamanhoLegivel(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2).replace('.', ',')} GB`
}
