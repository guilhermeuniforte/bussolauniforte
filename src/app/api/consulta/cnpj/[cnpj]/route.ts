import { consultarCnpjServidor } from '@/integrations/dados-publicos/cnpj-servidor'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

/** Consulta de CNPJ para o cadastro de clientes (só para usuários logados). */
export async function GET(_: Request, { params }: { params: Promise<{ cnpj: string }> }) {
  const supabase = await criarClienteServidor()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ erro: 'Sem sessão.' }, { status: 401 })

  const { cnpj } = await params
  const dados = await consultarCnpjServidor(cnpj)
  if (!dados)
    return Response.json({ erro: 'CNPJ não encontrado ou serviço indisponível.' }, { status: 404 })
  return Response.json(dados, { headers: { 'cache-control': 'private, max-age=3600' } })
}
