/**
 * Adaptador de e-mail e calendário. Implementação: Outlook / Microsoft Graph (Módulo 13).
 * O resto do sistema só conhece esta interface, para permitir trocar de provedor.
 */

export type MensagemEmail = {
  idExterno: string
  pasta: string
  de: string
  para: string[]
  assunto: string
  corpoTexto: string
  recebidoEm: Date
  anexos: { idExterno: string; nome: string; tipoMime: string; tamanho: number }[]
}

export type NovoEmail = {
  para: string[]
  assunto: string
  corpoHtml: string
}

export interface ProvedorEmail {
  /** Lista mensagens de uma pasta a partir de um marcador de sincronização (delta). */
  sincronizar(
    usuarioId: string,
    pasta: string,
    marcador?: string,
  ): Promise<{ mensagens: MensagemEmail[]; proximoMarcador: string; temMais: boolean }>
  enviar(usuarioId: string, email: NovoEmail): Promise<{ idExterno: string }>
  /** Link para abrir o e-mail original no Outlook (anexos não são copiados para economizar espaço). */
  linkOriginal(idExterno: string): string
}
