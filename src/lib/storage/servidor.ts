import 'server-only'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { BUCKET_AVATARES, BUCKET_DOCUMENTOS, VALIDADE_AVATAR, type UrlAssinada } from './index'

/**
 * URL temporária de um arquivo. Usa a sessão do usuário: se ele não puder ver o cliente do
 * caminho, o Storage recusa. `baixarComo` força o download com esse nome.
 */
export async function urlAssinada(
  caminho: string,
  segundos: number,
  baixarComo?: string,
): Promise<UrlAssinada | null> {
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS)
    .createSignedUrl(caminho, segundos, baixarComo ? { download: baixarComo } : undefined)
  if (error || !data) return null
  return { url: data.signedUrl, expiraEm: new Date(Date.now() + segundos * 1000) }
}

/** Remove arquivos de vez (rotina do sistema: lixeira vencida, exclusão pelo admin, envio que falhou). */
export async function removerArquivos(caminhos: string[]) {
  if (!caminhos.length) return
  await criarClienteServico().storage.from(BUCKET_DOCUMENTOS).remove(caminhos)
}

/** URL temporária (1 dia) da foto do perfil; sem foto ou sem acesso → null. */
export async function urlAvatar(caminho: string | null | undefined): Promise<string | null> {
  if (!caminho) return null
  const supabase = await criarClienteServidor()
  const { data } = await supabase.storage
    .from(BUCKET_AVATARES)
    .createSignedUrl(caminho, VALIDADE_AVATAR)
  return data?.signedUrl ?? null
}
