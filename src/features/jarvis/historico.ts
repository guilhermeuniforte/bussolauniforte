import type { Resposta } from './acoes'

// Conversa com contexto (Módulo 15.1): resume as últimas trocas da tela para a IA. Fica só no
// navegador de quem conversou; não vai para o banco.

type Troca = { frase: string; resposta: Resposta | null }

/** Texto curto do que o Jarvis respondeu (para a próxima pergunta entender o contexto). */
export function resumoDaResposta(r: Resposta): string {
  const partes = [r.entendi]
  if (r.tipo === 'lista' || r.tipo === 'texto') {
    if (r.texto) partes.push(r.texto)
    const itens = r.itens ?? []
    if (itens.length)
      partes.push(
        itens
          .slice(0, 10)
          .map((i) => `• ${i.titulo}${i.detalhe ? ` (${i.detalhe})` : ''}`)
          .join('\n'),
      )
    if (r.tipo === 'lista' && !itens.length) partes.push(r.vazio)
  }
  if (r.tipo === 'arquivos') {
    if (r.texto) partes.push(r.texto)
    partes.push(r.arquivos.map((a) => `• Arquivo: ${a.nome}`).join('\n'))
  }
  if (r.tipo === 'escolher')
    partes.push(
      r.texto,
      r.opcoes.map((o) => `• ${o.titulo}${o.detalhe ? ` (${o.detalhe})` : ''}`).join('\n'),
    )
  if (r.tipo === 'confirmar_tarefa') partes.push(`Tarefa proposta: ${r.dados.titulo}`)
  if (r.tipo === 'confirmar_compromisso') partes.push(`Compromisso proposto: ${r.dados.titulo}`)
  return partes.join('\n').slice(0, 3000)
}

/** Últimas 5 trocas respondidas, no formato que a IA recebe. */
export function historicoDasTrocas(trocas: Troca[]) {
  return trocas
    .filter((t) => t.resposta && t.resposta.tipo !== 'nao_entendi')
    .slice(-5)
    .flatMap((t) => [
      { papel: 'usuario' as const, conteudo: t.frase.slice(0, 2000) },
      { papel: 'assistente' as const, conteudo: resumoDaResposta(t.resposta!) },
    ])
}
