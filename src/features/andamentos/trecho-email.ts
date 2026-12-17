// Em andamento (Módulo 35): o que foi tratado em cada e-mail, em poucas linhas.
// Só o texto NOVO da mensagem: sem a conversa citada abaixo, sem assinatura e sem avisos
// automáticos ("[EXTERNAL]", "Esta mensagem é confidencial..."). Função pura, para testar.
// Número de cartão de crédito sai mascarado (LGPD, Módulo 45).

import { mascararCartao } from '@/lib/br/cartao'

export const TAMANHO_TRECHO = 300

/** Linha que marca o começo da conversa citada (resposta/encaminhamento). */
const INICIO_CITACAO = [
  /^>/,
  /^-{2,}\s*(mensagem original|original message|forwarded message|mensagem encaminhada)/i,
  /^_{5,}/,
  /^(de|from)\s*:\s*\S/i,
  /^(em|on)\s.+(escreveu|wrote)\s*:?\s*$/i,
  /^enviado do meu (iphone|android|celular)/i,
  /^enviada? (em|por)\s*:/i,
]

/** Linha que abre a assinatura ou a despedida. */
const INICIO_ASSINATURA = [
  /^--\s*$/,
  /^(atenciosamente|att\.?|at\.te|cordialmente|abra[çc]os?|abs\.?|grato|grata|obrigad[oa]s?[!.,]*|sauda[çc][õo]es|regards|best regards|thanks)[\s,.!]*$/i,
]

/** Avisos automáticos que não dizem nada do assunto. */
const AVISO = [
  /^\[?\s*external\s*\]?/i,
  /^(caution|cuidado|aten[çc][ãa]o)\s*:.*(external|externo|fora da organiza)/i,
  /(esta mensagem|este e-?mail|this (e-?mail|message)).{0,40}(confidencial|confidential|privileged|destinat)/i,
  /^(antes de imprimir|pense no meio ambiente|please consider the environment)/i,
  /^(você não costuma receber|you don.t often get email)/i,
]

/** Saudação curta no começo ("Bom dia,", "Prezados,", "Olá Fulano,"). */
const SAUDACAO =
  /^(bom dia|boa tarde|boa noite|ol[áa]|oi|prezad[oa]s?|caro|cara|car[oa]s|senhor(es|a)?|sr\.?|sra\.?|hello|hi|dear)\b[^.!?]{0,40}[,!:]?\s*$/i

/**
 * Trecho do que foi tratado no e-mail (até 300 caracteres, cortado no fim de uma palavra).
 * Vazio quando o e-mail não tem texto próprio (só anexo ou só a conversa citada).
 */
export function trechoDoEmail(corpo: string | null | undefined, tamanho = TAMANHO_TRECHO): string {
  const linhas = (corpo ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ ​‌‍﻿]/g, ' ')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())

  const uteis: string[] = []
  for (const linha of linhas) {
    if (INICIO_CITACAO.some((r) => r.test(linha))) break
    if (INICIO_ASSINATURA.some((r) => r.test(linha))) break
    if (!linha || AVISO.some((r) => r.test(linha))) continue
    if (uteis.length === 0 && SAUDACAO.test(linha)) continue
    uteis.push(linha)
  }
  const texto = mascararCartao(
    uteis
      .join(' ')
      .replace(/\[?\s*external\s*\]\s*/gi, '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
  if (texto.length <= tamanho) return texto
  const corte = texto.slice(0, tamanho + 1)
  const espaco = corte.lastIndexOf(' ')
  return `${corte.slice(0, espaco > tamanho * 0.6 ? espaco : tamanho).replace(/[\s,;:.-]+$/, '')}…`
}
