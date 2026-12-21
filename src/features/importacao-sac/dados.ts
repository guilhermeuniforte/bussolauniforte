import 'server-only'
import { listarTipos } from '@/features/documentos/dados'
import { configR2 } from '@/lib/storage/r2'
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
  // O PostgREST devolve no máximo 1.000 linhas por vez: busca em páginas.
  async function todas<T>(pagina: (de: number, ate: number) => PromiseLike<{ data: T[] | null }>) {
    const tudo: T[] = []
    for (let de = 0; ; de += 1000) {
      const { data } = await pagina(de, de + 999)
      tudo.push(...(data ?? []))
      if (!data || data.length < 1000) return tudo
    }
  }
  const [aps, tipos, { data: espacos }, hashes] = await Promise.all([
    todas((de, ate) =>
      supabase
        .from('apolices')
        .select('id, cliente_id, numero_apolice, seguradoras(nome), clientes(nome)')
        .not('numero_apolice', 'is', null)
        .order('fim_vigencia', { ascending: false })
        .order('id')
        .range(de, ate),
    ),
    listarTipos(supabase),
    supabase.rpc('espaco_armazenamento').maybeSingle(),
    todas((de, ate) =>
      supabase.from('documento_versoes').select('hash_sha256').order('id').range(de, ate),
    ),
  ])
  const apolices: ApoliceSac[] = aps.map((a) => ({
    id: a.id,
    clienteId: a.cliente_id,
    cliente: (a.clientes as { nome: string } | null)?.nome ?? '',
    numero: a.numero_apolice ?? '',
    seguradora: (a.seguradoras as { nome: string } | null)?.nome ?? '',
  }))
  return {
    apolices,
    tipos: tipos.map((t) => ({ id: t.id, nome: t.nome })),
    // Com o R2, o limite que importa é o dele (10 GB); sem ele, o do Supabase (1 GB).
    usaR2: !!configR2(),
    espaco: Number((configR2() ? espacos?.r2 : espacos?.supabase) ?? 0),
    hashes: hashes.map((h) => h.hash_sha256),
  }
}
