import { z } from 'zod'
import { cnpjValido, soAlfanumerico, telefoneValido } from '@/lib/br/validacoes'

// ------------------------------------------------------------------------------------
// Rótulos
// ------------------------------------------------------------------------------------
export const GRUPOS_RAMO = {
  automovel: 'Automóvel',
  patrimonial: 'Patrimonial',
  pessoas: 'Pessoas',
  transportes: 'Transportes',
  responsabilidade: 'Responsabilidade',
  garantia: 'Garantia',
  outro: 'Outro',
} as const
export type GrupoRamo = keyof typeof GRUPOS_RAMO

export const AREAS_CONTATO = {
  comercial: 'Comercial',
  sinistro: 'Sinistro',
  cobranca: 'Cobrança',
  emissao: 'Emissão',
  outro: 'Outro',
} as const
export type AreaContato = keyof typeof AREAS_CONTATO

// ------------------------------------------------------------------------------------
// Campos reutilizáveis (formulário → banco). Vazio vira null.
// ------------------------------------------------------------------------------------
export const vazioParaNull = (v: unknown) =>
  v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v

export const textoOpcional = (max = 500) =>
  z.preprocess(vazioParaNull, z.string().trim().max(max, 'Texto muito longo.').nullable())

export const cnpjOpcional = z.preprocess(
  vazioParaNull,
  z
    .string()
    .refine(cnpjValido, 'CNPJ inválido.')
    .transform((v) => {
      const c = soAlfanumerico(v)
      return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`
    })
    .nullable(),
)

export const emailOpcional = z.preprocess(
  vazioParaNull,
  z.string().trim().toLowerCase().pipe(z.email('E-mail inválido.')).nullable(),
)

export const telefoneOpcional = z.preprocess(
  vazioParaNull,
  z.string().refine(telefoneValido, 'Telefone inválido.').nullable(),
)

export const urlOpcional = z.preprocess((v) => {
  const t = vazioParaNull(v)
  return typeof t === 'string' && !/^https?:\/\//i.test(t) ? `https://${t.trim()}` : t
}, z.url('Endereço inválido.').nullable())

/** "25", "25,5" ou "25.5" → 25.5; vazio → null (campo em branco = não definido). */
export const percentualOpcional = z.preprocess(
  (v) => {
    const t = vazioParaNull(v)
    return typeof t === 'string' ? Number(t.replace('%', '').replace(',', '.').trim()) : t
  },
  z
    .number({ error: 'Informe um número.' })
    .min(0, 'Mínimo 0%.')
    .max(100, 'Máximo 100%.')
    .nullable(),
)

const uuidOpcional = z.preprocess(vazioParaNull, z.uuid().nullable())
const ativo = z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean())

// ------------------------------------------------------------------------------------
// Entidades
// ------------------------------------------------------------------------------------
/** Domínios de e-mail separados por vírgula, espaço ou ponto e vírgula ("@" e "www." são tirados). */
const dominiosEmail = z.preprocess(
  (v) =>
    typeof v === 'string'
      ? [
          ...new Set(
            v
              .split(/[\s,;]+/)
              .map((d) =>
                d
                  .trim()
                  .toLowerCase()
                  .replace(/^@|^www\./, ''),
              )
              .filter(Boolean),
          ),
        ]
      : (v ?? []),
  z
    .array(
      z
        .string()
        .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'Domínio inválido (ex.: portoseguro.com.br).'),
    )
    .max(10, 'Até 10 domínios.'),
)

export const seguradoraSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  dominios_email: dominiosEmail,
  razao_social: textoOpcional(200),
  cnpj: cnpjOpcional,
  codigo_susep: textoOpcional(20),
  site: urlOpcional,
  portal_corretor: urlOpcional,
  ativa: ativo,
  observacoes: textoOpcional(2000),
})

export const contatoSchema = z.object({
  seguradora_id: z.uuid(),
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  area: z.enum(Object.keys(AREAS_CONTATO) as [AreaContato, ...AreaContato[]]),
  email: emailOpcional,
  telefone: telefoneOpcional,
  whatsapp: telefoneOpcional,
  observacoes: textoOpcional(1000),
})

export const ramoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(80),
  grupo: z.enum(Object.keys(GRUPOS_RAMO) as [GrupoRamo, ...GrupoRamo[]], {
    error: 'Escolha o grupo.',
  }),
  dias_renovacao: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 45 : Number(v)),
    z
      .number({ error: 'Informe os dias.' })
      .int('Use um número inteiro.')
      .min(1, 'Mínimo 1 dia.')
      .max(180, 'Máximo 180 dias.'),
  ),
  ativo: ativo,
})

export const produtoSchema = z.object({
  seguradora_id: z.uuid('Escolha a seguradora.'),
  nome: z.string().trim().min(2, 'Informe o nome do produto.').max(120),
  ramos: z.array(z.uuid()).min(1, 'Marque pelo menos um ramo.'),
  ativo: ativo,
  observacoes: textoOpcional(1000),
})

export const parceiroSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  cnpj: cnpjOpcional,
  codigo_susep: textoOpcional(20),
  contato_nome: textoOpcional(120),
  email: emailOpcional,
  telefone: telefoneOpcional,
  ativo: ativo,
  observacoes: textoOpcional(1000),
})

export const corretorSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  email: emailOpcional,
  telefone: telefoneOpcional,
  ativo: ativo,
  observacoes: textoOpcional(1000),
})

export const regraSchema = z.object({
  produto_id: uuidOpcional,
  seguradora_id: uuidOpcional,
  ramo_id: uuidOpcional,
  parceiro_id: uuidOpcional,
  percentual_comissao: percentualOpcional,
  percentual_parceiro: percentualOpcional,
  ativa: ativo,
  observacoes: textoOpcional(1000),
})

export const tipoDocumentoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(80),
  tem_validade: z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean()),
  ordem: z.preprocess(
    (v) => (vazioParaNull(v) === null ? 100 : Number(v)),
    z.number({ error: 'Informe um número.' }).int().min(0).max(9999),
  ),
  ativo: ativo,
})

export const CATEGORIAS_EMAIL = {
  apolice_emitida: 'Apólice emitida',
  endosso: 'Endosso',
  sinistro: 'Sinistro',
  boleto: 'Boleto / parcela',
  renovacao: 'Renovação',
  cotacao: 'Cotação',
} as const

const expressaoOpcional = z.preprocess(
  vazioParaNull,
  z
    .string()
    .trim()
    .max(300, 'Texto muito longo.')
    .refine((t) => {
      try {
        new RegExp(t)
        return /\((?!\?)/.test(t)
      } catch {
        return false
      }
    }, 'Expressão inválida: precisa de um grupo ( ) com o número.')
    .nullable(),
)

export const modeloLeituraSchema = z
  .object({
    seguradora_id: uuidOpcional,
    categoria: z.enum(
      Object.keys(CATEGORIAS_EMAIL) as [
        keyof typeof CATEGORIAS_EMAIL,
        ...(keyof typeof CATEGORIAS_EMAIL)[],
      ],
      {
        error: 'Escolha o tipo.',
      },
    ),
    assunto_contem: textoOpcional(200),
    regex_apolice: expressaoOpcional,
    regex_sinistro: expressaoOpcional,
    regex_endosso: expressaoOpcional,
    ativo: ativo,
  })
  .refine((m) => m.assunto_contem || m.regex_apolice || m.regex_sinistro || m.regex_endosso, {
    path: ['assunto_contem'],
    message: 'Informe o texto do assunto ou uma expressão.',
  })

export type EntidadeCadastro =
  | 'seguradoras'
  | 'contatos_seguradora'
  | 'ramos'
  | 'produtos'
  | 'parceiros'
  | 'corretores'
  | 'regras_comissao'
  | 'tipos_documento'
  | 'modelos_leitura_email'

export const SCHEMAS = {
  seguradoras: seguradoraSchema,
  contatos_seguradora: contatoSchema,
  ramos: ramoSchema,
  produtos: produtoSchema,
  parceiros: parceiroSchema,
  corretores: corretorSchema,
  regras_comissao: regraSchema,
  tipos_documento: tipoDocumentoSchema,
  modelos_leitura_email: modeloLeituraSchema,
} as const

/** Mensagem amigável para erros do banco (duplicidade, vínculo, permissão). */
export function mensagemErroBanco(codigo: string | undefined, entidade: EntidadeCadastro): string {
  if (codigo === '23505') {
    return entidade === 'regras_comissao'
      ? 'Já existe uma regra para essa combinação de produto, seguradora e ramo. Edite a existente.'
      : 'Já existe um cadastro com esse nome (ou CNPJ).'
  }
  if (codigo === '23503')
    return 'Este cadastro está em uso e não pode ser excluído. Desative em vez de excluir.'
  if (codigo === '42501') return 'Só o administrador pode alterar os cadastros.'
  if (codigo === '23514' && entidade === 'regras_comissao')
    return 'Confira os percentuais (0 a 100%) e se o ramo faz parte do produto escolhido.'
  return 'Não foi possível salvar. Tente de novo.'
}
