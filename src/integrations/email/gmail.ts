import 'server-only'
import nodemailer, { type Transporter } from 'nodemailer'
import { envServidor } from '@/lib/env'
import { destinatariosReais, esc, type Mensagem } from '@/features/emails/modelos'

/**
 * Envio pelo Gmail da corretora (bussoladeseguros@gmail.com), por SMTP com senha de app
 * (Módulo 27). Fora da produção, tudo vai só para a caixa central, com o aviso de para quem iria.
 * Variáveis na Cloudflare: GMAIL_USUARIO e GMAIL_SENHA_APP (nunca no código nem no chat).
 *
 * Na Cloudflare Workers (Módulo 49, D189) o nodemailer não consegue abrir a conexão com o Gmail;
 * lá o envio usa o worker-mailer, que fala SMTP pelos sockets da Cloudflare. No computador
 * (npm run dev) e nos testes continua o nodemailer.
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

/** Está rodando na Cloudflare Workers? */
const naCloudflare = () =>
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers'

type Envio = {
  de: { nome: string; email: string }
  para: string[]
  assunto: string
  html: string
  texto: string
  anexos: Anexo[]
}

type WorkerMailerTipo = typeof import('worker-mailer').WorkerMailer

async function enviarPelaCloudflare(e: Envio) {
  // Colocado pelo cloudflare/worker.ts (o bundle do Next não importa "cloudflare:sockets").
  const WorkerMailer = (globalThis as unknown as { __bussolaMailer?: WorkerMailerTipo })
    .__bussolaMailer
  if (!WorkerMailer) throw new Error('Envio de e-mail indisponível neste servidor.')
  const mailer = await WorkerMailer.connect({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    authType: 'plain',
    credentials: {
      username: envServidor('GMAIL_USUARIO'),
      password: envServidor('GMAIL_SENHA_APP'),
    },
  })
  try {
    await mailer.send({
      from: { name: e.de.nome, email: e.de.email },
      to: e.para,
      subject: e.assunto,
      html: e.html,
      text: e.texto,
      attachments: e.anexos.map((a) => ({
        filename: a.nome,
        content: a.conteudo.toString('base64'),
        mimeType: a.tipo,
      })),
    })
  } finally {
    await mailer.close().catch(() => undefined)
  }
}

export async function enviarEmail(para: string[], m: Mensagem, anexos: Anexo[] = []) {
  const producao = emProducao()
  const destino = destinatariosReais(para, producao)
  if (destino.length === 0) return 0
  const aviso = producao
    ? ''
    : `<p style="margin:0;padding:10px 16px;background:#fff4ec;color:#7a2d00;font:13px Arial,sans-serif">Homologação: este e-mail iria para ${esc(para.join(', '))}.</p>`
  const envio: Envio = {
    de: { nome: 'Bússola · Uniforte Seguros', email: envServidor('GMAIL_USUARIO') },
    para: destino,
    assunto: producao ? m.assunto : `[HOMOLOGAÇÃO] ${m.assunto}`,
    html: aviso + m.html,
    texto: (producao ? '' : `[Homologação: iria para ${para.join(', ')}]\n\n`) + m.texto,
    anexos,
  }
  if (naCloudflare()) {
    await enviarPelaCloudflare(envio)
    return destino.length
  }
  await conexao().sendMail({
    from: { name: envio.de.nome, address: envio.de.email },
    to: envio.para,
    subject: envio.assunto,
    html: envio.html,
    text: envio.texto,
    attachments: anexos.map((a) => ({
      filename: a.nome,
      content: a.conteudo,
      contentType: a.tipo,
    })),
  })
  return destino.length
}
