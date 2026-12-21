'use server'

import { exigirAdmin } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

/** Marca o documento como importado do SacWeb (Módulo 46). */
export async function marcarImportadoSac(documentoId: string, codigoSac?: string) {
  await exigirAdmin()
  if (!/^[0-9a-f-]{36}$/.test(documentoId)) return
  const supabase = await criarClienteServidor()
  await supabase
    .from('documentos')
    .update({
      descricao: `Importado do SAC${codigoSac ? ` (código SAC ${codigoSac.slice(0, 20)})` : ''} em ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`,
    })
    .eq('id', documentoId)
}
