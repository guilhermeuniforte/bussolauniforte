/**
 * Camada de armazenamento de arquivos.
 *
 * Todo acesso a arquivos passa por aqui, nunca direto pelo SDK do Supabase.
 * Hoje: Supabase Storage (bucket privado, 1 GB grátis).
 * Amanhã: Cloudflare R2 (10 GB grátis), trocando só a implementação.
 * A implementação real entra no Módulo 5 (Central de documentos).
 */

export type UrlAssinada = { url: string; expiraEm: Date }

export interface ProvedorArmazenamento {
  /** Envia um arquivo para o caminho informado (ex.: clientes/<id>/<doc>/<versao>.pdf). */
  enviar(caminho: string, conteudo: Blob | ArrayBuffer, tipoMime: string): Promise<void>
  /** Gera uma URL temporária. Só chame depois de checar a permissão do usuário. */
  urlAssinada(caminho: string, validadeSegundos: number): Promise<UrlAssinada>
  /** Move para a lixeira lógica; a exclusão definitiva é só do admin. */
  remover(caminho: string): Promise<void>
  /** Espaço ocupado em bytes, para o painel de limites gratuitos. */
  espacoUsado(): Promise<number>
}
