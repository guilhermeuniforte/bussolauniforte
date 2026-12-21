import 'server-only'
import { listarTipos } from '@/features/documentos/dados'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export type ApoliceSac = {
  id: string
  clienteId: string
  cliente: string
  numero: string
  seguradora: string
}

/** O que a aba receptora precisa: as apólices, os tipos, o espaço usado e os arquivos que já existem. */
export async function dadosReceptorSac() {
  const supabase = await criarClienteServidor()
  const [aps, tipos, { data: espaco }, hashes] = await Promise.all([
    supabase
      .from('apolices')
      .select('id, cliente_id, numero_apolice, seguradoras(nome), clientes(nome)')
      .not('numero_apolice', 'is', null)
      .order('fim_vigencia', { ascending: false })
      .range(0, 9999),
    listarTipos(supabase),
    supabase.rpc('espaco_documentos'),
    supabase.from('documento_versoes').select('hash_sha256').range(0, 49999),
  ])
  const apolices: ApoliceSac[] = (aps.data ?? []).map((a) => ({
    id: a.id,
    clienteId: a.cliente_id,
    cliente: (a.clientes as { nome: string } | null)?.nome ?? '',
    numero: a.numero_apolice ?? '',
    seguradora: (a.seguradoras as { nome: string } | null)?.nome ?? '',
  }))
  return {
    apolices,
    tipos: tipos.map((t) => ({ id: t.id, nome: t.nome })),
    espaco: Number(espaco ?? 0),
    hashes: (hashes.data ?? []).map((h) => h.hash_sha256),
  }
}
