import 'server-only'
import { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { removerArquivos } from '@/lib/storage/servidor'

/**
 * Esvazia a lixeira: documentos excluídos há mais de 30 dias saem de vez (registro e arquivos).
 * Rotina do sistema, chamada pela verificação diária (/api/saude?banco=1). Idempotente.
 */
export async function esvaziarLixeiraVencida(): Promise<number> {
  const supabase = criarClienteServico()
  const limite = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const { data: docs } = await supabase
    .from('documentos')
    .select('id, documento_versoes(caminho)')
    .lt('excluido_em', limite)
    .limit(200)
  if (!docs?.length) return 0
  const caminhos = docs.flatMap((d) => d.documento_versoes.map((v) => v.caminho))
  const { error } = await supabase
    .from('documentos')
    .delete()
    .in(
      'id',
      docs.map((d) => d.id),
    )
  if (error) return 0
  await removerArquivos(caminhos)
  return docs.length
}
