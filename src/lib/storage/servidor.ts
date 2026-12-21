import 'server-only'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import {
  BUCKET_AVATARES,
  BUCKET_DOCUMENTOS,
  ehR2,
  PREFIXO_R2,
  VALIDADE_AVATAR,
  type UrlAssinada,
} from './index'
import { configR2, enviarR2, removerR2, urlLeituraR2 } from './r2'

/**
 * URL temporária de um arquivo. Usa a sessão do usuário: se ele não puder ver o cliente do
 * caminho, o Storage recusa (no R2, a conferência é feita aqui, pela versão do documento que o
 * usuário enxerga com o RLS). `baixarComo` força o download com esse nome.
 */
export async function urlAssinada(
  caminho: string,
  segundos: number,
  baixarComo?: string,
): Promise<UrlAssinada | null> {
  const supabase = await criarClienteServidor()
  if (ehR2(caminho)) {
    const { data: visivel } = await supabase
      .from('documento_versoes')
      .select('id')
      .eq('caminho', caminho)
      .maybeSingle()
    if (!visivel) return null
    const url = await urlLeituraR2(caminho, segundos, baixarComo)
    return url ? { url, expiraEm: new Date(Date.now() + segundos * 1000) } : null
  }
  const { data, error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS)
    .createSignedUrl(caminho, segundos, baixarComo ? { download: baixarComo } : undefined)
  if (error || !data) return null
  return { url: data.signedUrl, expiraEm: new Date(Date.now() + segundos * 1000) }
}

/** Remove arquivos de vez (rotina do sistema: lixeira vencida, exclusão pelo admin, envio que falhou). */
export async function removerArquivos(caminhos: string[]) {
  if (!caminhos.length) return
  const r2 = caminhos.filter(ehR2)
  const supa = caminhos.filter((c) => !ehR2(c))
  if (r2.length) await removerR2(r2)
  if (supa.length) await criarClienteServico().storage.from(BUCKET_DOCUMENTOS).remove(supa)
}

/**
 * Envio feito pelo servidor (anexos de e-mail). Vai para o R2 quando configurado; senão, para o
 * Supabase. Devolve o caminho gravado ou null.
 */
export async function enviarArquivoServidor(
  caminhoBase: string,
  bytes: Uint8Array,
  tipo: string,
): Promise<string | null> {
  if (configR2()) {
    const { data: cabe } = await criarClienteServico().rpc('r2_pode_enviar', {
      p_tamanho: bytes.byteLength,
    })
    if (cabe === false) return null
    const caminho = PREFIXO_R2 + caminhoBase
    return (await enviarR2(caminho, bytes, tipo)) ? caminho : null
  }
  const { error } = await criarClienteServico()
    .storage.from(BUCKET_DOCUMENTOS)
    .upload(caminhoBase, bytes, { contentType: tipo, upsert: false })
  return error ? null : caminhoBase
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
