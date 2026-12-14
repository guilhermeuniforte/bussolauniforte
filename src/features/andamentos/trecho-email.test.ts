import { describe, expect, it } from 'vitest'
import { trechoDoEmail } from './trecho-email'

describe('trechoDoEmail', () => {
  it('pega só o texto novo: sem saudação, assinatura e conversa citada', () => {
    const corpo = [
      'Bom dia, Marco!',
      '',
      'A seguradora pediu as fotos do veículo e o BO para seguir com o sinistro.',
      'Consegue enviar até sexta?',
      '',
      'Atenciosamente,',
      'Fulano de Tal',
      'Seguradora X',
      '',
      'De: Marco Túlio <marco.tulio@uniforteseguros.com.br>',
      'Enviado: segunda-feira',
      'Assunto: Sinistro',
      'Texto antigo que não interessa.',
    ].join('\r\n')
    expect(trechoDoEmail(corpo)).toBe(
      'A seguradora pediu as fotos do veículo e o BO para seguir com o sinistro. Consegue enviar até sexta?',
    )
  })

  it('ignora avisos de e-mail externo e de confidencialidade', () => {
    const corpo =
      '[EXTERNAL]\nCuidado: este e-mail veio de fora da organização.\nSegue a proposta da renovação com 5% de desconto.\nEsta mensagem é confidencial e destinada apenas ao destinatário.'
    expect(trechoDoEmail(corpo)).toBe('Segue a proposta da renovação com 5% de desconto.')
  })

  it('para na citação "Em ... escreveu:" e em linhas com ">"', () => {
    expect(trechoDoEmail('Pode emitir.\nEm 10/12/2026 09:00, Fulano escreveu:\n> pergunta')).toBe(
      'Pode emitir.',
    )
    expect(trechoDoEmail('Ok, recebido.\n> texto antigo')).toBe('Ok, recebido.')
  })

  it('corta textos longos no fim de uma palavra, com reticências', () => {
    const t = trechoDoEmail('palavra '.repeat(80))
    expect(t.length).toBeLessThanOrEqual(301)
    expect(t.endsWith('palavra…')).toBe(true)
  })

  it('e-mail sem texto próprio fica vazio', () => {
    expect(trechoDoEmail('')).toBe('')
    expect(trechoDoEmail(null)).toBe('')
    expect(trechoDoEmail('De: alguém\nTexto citado')).toBe('')
  })

  it('tira tags de HTML que sobrarem', () => {
    expect(trechoDoEmail('<p>Apólice <b>emitida</b>.</p>')).toBe('Apólice emitida.')
  })
})
