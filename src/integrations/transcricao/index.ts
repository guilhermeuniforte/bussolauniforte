/**
 * Adaptador de transcrição de voz (microfone do Jarvis, Módulo 15).
 * Padrão gratuito: reconhecimento de voz do próprio navegador (pt-BR), que roda no cliente.
 * Uma API paga só entra aqui se a do navegador não for boa o bastante no celular.
 */
export interface Transcritor {
  transcrever(audio: Blob, idioma: 'pt-BR'): Promise<{ texto: string }>
}
