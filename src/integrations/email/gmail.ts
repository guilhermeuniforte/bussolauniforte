import 'server-only'
import nodemailer, { type Transporter } from 'nodemailer'
import { envServidor } from '@/lib/env'
import { destinatariosReais, esc, type Mensagem } from '@/features/emails/modelos'

/**
 * Envio pelo Gmail da corretora (bussoladeseguros@gmail.com), por SMTP com senha de app
 * (Módulo 27). Fora da produção, tudo vai só para a caixa central, com o aviso de para quem iria.
 * Variáveis na Vercel: GMAIL_USUARIO e GMAIL_SENHA_APP (nunca no código nem no chat).
 */

let transporte: Transporter | null = null

function conexao() {
  if (!transporte) {
    transporte = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: envServidor('GMAIL_USUARIO'), pass: envServidor('GMAIL_SENHA_APP') },
    })
  }
  return transporte
}

export const emProducao = () => process.env.NEXT_PUBLIC_AMBIENTE === 'producao'

export type Anexo = { nome: string; conteudo: Buffer; tipo: string }

export async function enviarEmail(para: string[], m: Mensagem, anexos: Anexo[] = []) {
  const producao = emProducao()
  const destino = destinatariosReais(para, producao)
  if (destino.length === 0) return 0
  const aviso = producao
    ? ''
    : `<p style="margin:0;padding:10px 16px;background:#fff4ec;color:#7a2d00;font:13px Arial,sans-serif">Homologação: este e-mail iria para ${esc(para.join(', '))}.</p>`
  await conexao().sendMail({
    from: { name: 'Bússola · Uniforte Seguros', address: envServidor('GMAIL_USUARIO') },
    to: destino,
    subject: producao ? m.assunto : `[HOMOLOGAÇÃO] ${m.assunto}`,
    html: aviso + m.html,
    text: (producao ? '' : `[Homologação: iria para ${para.join(', ')}]\n\n`) + m.texto,
    attachments: anexos.map((a) => ({
      filename: a.nome,
      content: a.conteudo,
      contentType: a.tipo,
    })),
  })
  return destino.length
}
