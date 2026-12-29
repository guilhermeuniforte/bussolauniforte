// Ponto de entrada do Worker na Cloudflare (Módulo 49, D189).
// Usa o Worker gerado pelo OpenNext e acrescenta o que o bundle do Next não consegue importar:
// o worker-mailer (SMTP do Gmail) depende de "cloudflare:sockets", que só existe aqui. Ele fica
// disponível em globalThis.__bussolaMailer para src/integrations/email/gmail.ts. (Fora do tsconfig:
// o arquivo importado só existe depois do build da Cloudflare.)
import worker from '../.open-next/worker.js'
import { WorkerMailer } from 'worker-mailer'

;(globalThis as unknown as { __bussolaMailer?: typeof WorkerMailer }).__bussolaMailer = WorkerMailer

export default worker
