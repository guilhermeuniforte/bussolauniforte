import { consultaCnpjPdf } from '@/features/consulta-cnpj/pdf'
import { consultarCnpjCompleto } from '@/integrations/dados-publicos/cnpj-servidor'
import { cnpjValido, soAlfanumerico } from '@/lib/br/validacoes'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

/** PDF da consulta de CNPJ do Início (Módulo 44), só para usuários logados. */
export async function GET(_: Request, { params }: { params: Promise<{ cnpj: string }> }) {
  const supabase = await criarClienteServidor()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return new Response('Sem sessão.', { status: 401 })
  const cnpj = soAlfanumerico((await params).cnpj)
  if (!cnpjValido(cnpj)) return new Response('CNPJ inválido.', { status: 400 })
  const dados = await consultarCnpjCompleto(cnpj)
  if (!dados) return new Response('CNPJ não encontrado ou consulta fora do ar.', { status: 404 })
  const pdf = await consultaCnpjPdf(cnpj, dados, new Date())
  return new Response(Buffer.from(pdf), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="consulta-cnpj-${cnpj}.pdf"`,
      'cache-control': 'private, no-store',
    },
  })
}
