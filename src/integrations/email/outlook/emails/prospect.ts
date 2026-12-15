import 'server-only'
import { consultarCnpjServidor } from '@/integrations/dados-publicos/cnpj-servidor'
import type { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { nomeBateComAssunto, type Reconhecido } from './reconhecer'

type Db = ReturnType<typeof criarClienteServico>

/** Até quantos CNPJs do e-mail são consultados (cada consulta vai à BrasilAPI). */
const MAX_CONSULTAS = 3

/**
 * Prospect a partir do e-mail (Módulo 39): consulta os CNPJs citados (assunto, corpo e PDFs) e
 * cadastra a empresa cuja razão social aparece no assunto. Seguradora e corretora ficam de fora.
 */
export async function prospectDoEmail(
  db: Db,
  usuarioId: string,
  remetente: string,
  assunto: string,
  r: Reconhecido,
): Promise<{ id: string; nome: string } | null> {
  const cnpjs = [...new Set(r.documentos.filter((d) => d.length === 14))].slice(0, MAX_CONSULTAS)
  for (const cnpj of cnpjs) {
    const dados = await consultarCnpjServidor(cnpj)
    if (!dados?.razaoSocial) continue
    if (/segur|corretor/i.test(`${dados.razaoSocial} ${dados.nomeFantasia}`)) continue
    if (!nomeBateComAssunto([dados.razaoSocial, dados.nomeFantasia], assunto)) continue
    const { data: id } = await db.rpc('email_criar_prospect', {
      p_usuario: usuarioId,
      p: {
        documento: cnpj,
        nome: dados.razaoSocial,
        nome_fantasia: dados.nomeFantasia,
        email: dados.email,
        telefone: dados.telefone,
        cnae: dados.cnae,
        remetente,
        assunto,
      },
    })
    if (id) return { id: id as string, nome: dados.razaoSocial }
  }
  return null
}
