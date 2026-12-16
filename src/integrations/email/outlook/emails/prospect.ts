import 'server-only'
import { consultarCnpjCompleto } from '@/integrations/dados-publicos/cnpj-servidor'
import type { criarClienteServico } from '@/lib/supabase/cliente-servico'
import { nomeBateComAssunto, nomePessoaDoAssunto, type Reconhecido } from './reconhecer'

type Db = ReturnType<typeof criarClienteServico>

/** Até quantos CNPJs do e-mail são consultados (cada consulta vai à BrasilAPI). */
const MAX_CONSULTAS = 3

/**
 * Prospect a partir do e-mail (Módulo 39): consulta os CNPJs citados (assunto, corpo e PDFs) e
 * cadastra a empresa cuja razão social aparece no assunto. Seguradora e corretora ficam de fora.
 * Sem empresa, pessoa física (Módulo 41: auto, residencial etc.): o nome completo do assunto, com o
 * CPF quando o e-mail traz um só.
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
    const dados = await consultarCnpjCompleto(cnpj)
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
        // Cadastro o mais completo possível (16/12/2026): inscrição estadual e endereço.
        inscricao_estadual: dados.inscricaoEstadual,
        cep: dados.cep,
        logradouro: dados.logradouro,
        numero: dados.numero,
        complemento: dados.complemento,
        bairro: dados.bairro,
        cidade: dados.cidade,
        uf: dados.uf,
        remetente,
        assunto,
      },
    })
    if (id) return { id: id as string, nome: dados.razaoSocial }
  }
  const nome = nomePessoaDoAssunto(assunto)
  if (!nome) return null
  const cpfs = [...new Set(r.documentos.filter((d) => d.length === 11))]
  const { data: id } = await db.rpc('email_criar_prospect', {
    p_usuario: usuarioId,
    p: {
      tipo: 'pf',
      documento: cpfs.length === 1 ? cpfs[0] : '',
      nome,
      remetente,
      assunto,
    },
  })
  return id ? { id: id as string, nome } : null
}
