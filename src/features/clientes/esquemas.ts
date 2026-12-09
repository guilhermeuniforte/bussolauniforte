import { z } from 'zod'
import {
  cepValido,
  cpfValido,
  cnpjValido,
  dataBrParaIso,
  moedaParaNumero,
  placaValida,
  soAlfanumerico,
  soDigitos,
} from '@/lib/br/validacoes'
import {
  emailOpcional,
  telefoneOpcional,
  textoOpcional,
  vazioParaNull,
} from '@/features/cadastros/esquemas'

// ------------------------------------------------------------------------------------
// Rótulos
// ------------------------------------------------------------------------------------
export const TIPOS_CLIENTE = { pf: 'Pessoa física', pj: 'Pessoa jurídica' } as const
export const STATUS_CLIENTE = { prospect: 'Prospect', ativo: 'Ativo', inativo: 'Inativo' } as const
export const ORIGENS_CLIENTE = {
  indicacao: 'Indicação',
  site: 'Site',
  prospeccao: 'Prospecção',
  parceiro: 'Parceiro',
  outro: 'Outro',
} as const
export const ESTADOS_CIVIS = {
  solteiro: 'Solteiro(a)',
  casado: 'Casado(a)',
  uniao_estavel: 'União estável',
  divorciado: 'Divorciado(a)',
  separado: 'Separado(a)',
  viuvo: 'Viúvo(a)',
} as const
export const TIPOS_BEM = {
  veiculo: 'Veículo',
  imovel: 'Imóvel',
  carga: 'Carga',
  equipamento: 'Equipamento',
  outro: 'Outro',
} as const

/**
 * Vínculos: "origem <tipo> destino". `direto` é como se lê saindo da origem; `inverso`, chegando
 * no destino. Tipos sem direção usam o mesmo texto dos dois lados.
 */
export const TIPOS_VINCULO = {
  socio: {
    rotulo: 'Sócio(a)',
    direto: 'é sócio(a) de',
    inverso: 'tem como sócio(a)',
    direcional: true,
  },
  administrador: {
    rotulo: 'Administrador(a)',
    direto: 'administra',
    inverso: 'é administrada por',
    direcional: true,
  },
  pai_mae: {
    rotulo: 'Pai / mãe',
    direto: 'é pai/mãe de',
    inverso: 'é filho(a) de',
    direcional: true,
  },
  procurador: {
    rotulo: 'Procurador(a)',
    direto: 'é procurador(a) de',
    inverso: 'tem como procurador(a)',
    direcional: true,
  },
  conjuge: {
    rotulo: 'Cônjuge',
    direto: 'é cônjuge de',
    inverso: 'é cônjuge de',
    direcional: false,
  },
  irmao: {
    rotulo: 'Irmão / irmã',
    direto: 'é irmão/irmã de',
    inverso: 'é irmão/irmã de',
    direcional: false,
  },
  parente: {
    rotulo: 'Outro parente',
    direto: 'é parente de',
    inverso: 'é parente de',
    direcional: false,
  },
  grupo_economico: {
    rotulo: 'Mesmo grupo econômico',
    direto: 'é do mesmo grupo de',
    inverso: 'é do mesmo grupo de',
    direcional: false,
  },
  outro: {
    rotulo: 'Outro',
    direto: 'tem vínculo com',
    inverso: 'tem vínculo com',
    direcional: false,
  },
} as const

export type TipoVinculo = keyof typeof TIPOS_VINCULO
export type StatusCliente = keyof typeof STATUS_CLIENTE
export type OrigemCliente = keyof typeof ORIGENS_CLIENTE

const chaves = <T extends Record<string, unknown>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]

// ------------------------------------------------------------------------------------
// Campos
// ------------------------------------------------------------------------------------
const dataOpcional = z.preprocess(
  vazioParaNull,
  z
    .string()
    .transform((v, ctx) => {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : dataBrParaIso(v)
      if (!iso) ctx.addIssue({ code: 'custom', message: 'Data inválida (dd/mm/aaaa).' })
      return iso ?? ''
    })
    .nullable(),
)

const moedaOpcional = z.preprocess(
  (v) => {
    const t = vazioParaNull(v)
    return typeof t === 'string' ? (moedaParaNumero(t) ?? Number.NaN) : t
  },
  z.number({ error: 'Valor inválido.' }).min(0, 'Valor inválido.').nullable(),
)

const enumOpcional = <T extends Record<string, unknown>>(o: T, msg = 'Opção inválida.') =>
  z.preprocess(vazioParaNull, z.enum(chaves(o), { error: msg }).nullable())

/** Documento guardado só com letras e números (ex.: 52998224725 / 11222333000181). */
const documentoOpcional = z.preprocess(
  vazioParaNull,
  z
    .string()
    .transform((v) => soAlfanumerico(v))
    .nullable(),
)

const cepOpcional = z.preprocess(
  vazioParaNull,
  z
    .string()
    .refine(cepValido, 'CEP inválido.')
    .transform((v) => `${soDigitos(v).slice(0, 5)}-${soDigitos(v).slice(5)}`)
    .nullable(),
)

// ------------------------------------------------------------------------------------
// Cliente
// ------------------------------------------------------------------------------------
export const clienteSchema = z
  .object({
    tipo: z.enum(chaves(TIPOS_CLIENTE), { error: 'Escolha pessoa física ou jurídica.' }),
    nome: z.string().trim().min(2, 'Informe o nome.').max(200),
    nome_fantasia: textoOpcional(200),
    documento: documentoOpcional,
    data_nascimento: dataOpcional,
    profissao: textoOpcional(120),
    cnae: textoOpcional(120),
    rntrc: textoOpcional(20),
    estado_civil: enumOpcional(ESTADOS_CIVIS),
    cnh_numero: z.preprocess(
      vazioParaNull,
      z
        .string()
        .transform(soDigitos)
        .pipe(z.string().regex(/^\d{9,11}$/, 'CNH inválida.'))
        .nullable(),
    ),
    cnh_categoria: z.preprocess(
      vazioParaNull,
      z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^(ACC|A|B|C|D|E|AB|AC|AD|AE)$/, 'Categoria inválida.')
        .nullable(),
    ),
    cnh_validade: dataOpcional,
    inscricao_estadual: textoOpcional(30),
    renda_mensal: moedaOpcional,
    faturamento_anual: moedaOpcional,
    cliente_desde: dataOpcional,
    origem: enumOpcional(ORIGENS_CLIENTE),
    indicado_por: textoOpcional(200),
    corretor_responsavel_id: z.preprocess(vazioParaNull, z.uuid().nullable()),
    status: z.enum(chaves(STATUS_CLIENTE)),
    observacoes: textoOpcional(5000),
  })
  .superRefine((c, ctx) => {
    if (c.documento) {
      const ok =
        c.tipo === 'pf'
          ? c.documento.length === 11 && cpfValido(c.documento)
          : c.documento.length === 14 && cnpjValido(c.documento)
      if (!ok)
        ctx.addIssue({
          code: 'custom',
          path: ['documento'],
          message: c.tipo === 'pf' ? 'CPF inválido.' : 'CNPJ inválido.',
        })
    }
  })
  // Campos que não fazem sentido para o tipo escolhido são limpos.
  .transform((c) =>
    c.tipo === 'pf'
      ? {
          ...c,
          nome_fantasia: null,
          cnae: null,
          rntrc: c.rntrc,
          inscricao_estadual: c.inscricao_estadual,
          faturamento_anual: null,
        }
      : {
          ...c,
          estado_civil: null,
          cnh_numero: null,
          cnh_categoria: null,
          cnh_validade: null,
          renda_mensal: null,
          profissao: null,
        },
  )

export type DadosCliente = z.infer<typeof clienteSchema>

// ------------------------------------------------------------------------------------
// Contato, bem, vínculo, anotação
// ------------------------------------------------------------------------------------
/** Lista vinda de vários campos com o mesmo nome; vazios saem. */
const lista = <T extends z.ZodType>(item: T, max: number, msg: string) =>
  z.preprocess(
    (v) =>
      (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).filter(
        (x) => String(x ?? '').trim() !== '',
      ),
    z.array(item).max(max, msg),
  )

/** Contato do cliente: vários telefones (telefone e WhatsApp juntos) e vários e-mails. */
export const contatoClienteSchema = z
  .object({
    cliente_id: z.uuid(),
    nome: z.string().trim().min(2, 'Informe o nome.').max(120),
    cargo: textoOpcional(80),
    telefones: lista(telefoneOpcional.pipe(z.string()), 10, 'No máximo 10 telefones.'),
    emails: lista(emailOpcional.pipe(z.string()), 10, 'No máximo 10 e-mails.'),
    principal: z.preprocess((v) => v === 'on' || v === true, z.boolean()),
    observacoes: textoOpcional(1000),
    data_nascimento: dataOpcional,
  })
  // As colunas antigas são preenchidas pelo banco com o primeiro item da lista.
  .transform((d) => ({ ...d, telefone: null, email: null, whatsapp: null }))

export const TIPOS_ENDERECO = {
  principal: 'Principal',
  comercial: 'Comercial',
  residencial: 'Residencial',
  cobranca: 'Cobrança',
  entrega: 'Entrega',
  filial: 'Filial',
  outro: 'Outro',
} as const

const ufOpcional = z.preprocess(
  vazioParaNull,
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'UF inválida.')
    .nullable(),
)

export const enderecoSchema = z
  .object({
    cliente_id: z.uuid(),
    tipo: z.enum(chaves(TIPOS_ENDERECO), { error: 'Escolha o tipo.' }),
    cep: cepOpcional,
    logradouro: textoOpcional(200),
    numero: textoOpcional(20),
    complemento: textoOpcional(100),
    bairro: textoOpcional(100),
    cidade: textoOpcional(100),
    uf: ufOpcional,
    principal: z.preprocess((v) => v === 'on' || v === true, z.boolean()),
    observacoes: textoOpcional(1000),
  })
  .refine((e) => e.logradouro || e.cidade || e.cep, {
    path: ['logradouro'],
    message: 'Informe ao menos o CEP, o logradouro ou a cidade.',
  })

/** Dados que vieram da consulta à Receita, gravados junto com o cliente novo. */
export const extrasReceitaSchema = z.object({
  endereco: z
    .object({
      cep: z.string().optional(),
      logradouro: z.string().optional(),
      numero: z.string().optional(),
      complemento: z.string().optional(),
      bairro: z.string().optional(),
      cidade: z.string().optional(),
      uf: z.string().optional(),
    })
    .nullable()
    .optional(),
  contato: z
    .object({ email: z.string().optional(), telefone: z.string().optional() })
    .nullable()
    .optional(),
  socios: z
    .array(
      z.object({
        nome: z.string(),
        qualificacao: z.string(),
        tipo: z.enum(['pf', 'pj']),
        documento: z.string().nullable(),
      }),
    )
    .optional(),
})

export const bemSchema = z
  .object({
    cliente_id: z.uuid(),
    tipo: z.enum(chaves(TIPOS_BEM), { error: 'Escolha o tipo.' }),
    descricao: z.string().trim().min(2, 'Descreva o bem.').max(200),
    placa: z.preprocess(
      vazioParaNull,
      z.string().refine(placaValida, 'Placa inválida.').transform(soAlfanumerico).nullable(),
    ),
    chassi: textoOpcional(30),
    renavam: textoOpcional(20),
    marca: textoOpcional(60),
    modelo: textoOpcional(80),
    ano_fabricacao: textoOpcional(4),
    ano_modelo: textoOpcional(4),
    uso: textoOpcional(80),
    endereco: textoOpcional(300),
    valor: moedaOpcional,
    observacoes: textoOpcional(1000),
  })
  .transform(({ cliente_id, tipo, descricao, placa, ...resto }) => ({
    cliente_id,
    tipo,
    descricao,
    placa: tipo === 'veiculo' ? placa : null,
    dados: Object.fromEntries(
      Object.entries(resto).filter(([, v]) => v !== null && v !== undefined),
    ),
  }))

export const vinculoSchema = z
  .object({
    cliente_id: z.uuid(),
    outro_id: z.uuid('Escolha a pessoa ou empresa.'),
    tipo: z.enum(chaves(TIPOS_VINCULO), { error: 'Escolha o tipo de vínculo.' }),
    // "sai": o cliente da ficha é a origem ("Fulano é sócio de X"); "chega": é o destino.
    sentido: z.enum(['sai', 'chega']),
    participacao: z.preprocess(
      (v) => {
        const t = vazioParaNull(v)
        return typeof t === 'string' ? Number(t.replace('%', '').replace(',', '.')) : t
      },
      z
        .number({ error: 'Informe um número.' })
        .gt(0, 'Maior que 0%.')
        .max(100, 'Máximo 100%.')
        .nullable(),
    ),
    descricao: textoOpcional(200),
  })
  .refine((v) => v.cliente_id !== v.outro_id, {
    path: ['outro_id'],
    message: 'Escolha outra pessoa ou empresa.',
  })
  .transform((v) => ({
    cliente_origem_id: v.sentido === 'sai' ? v.cliente_id : v.outro_id,
    cliente_destino_id: v.sentido === 'sai' ? v.outro_id : v.cliente_id,
    tipo: v.tipo,
    participacao: v.tipo === 'socio' ? v.participacao : null,
    descricao: v.descricao,
  }))

export const anotacaoSchema = z.object({
  cliente_id: z.uuid(),
  texto: z.string().trim().min(1, 'Escreva a anotação.').max(5000),
})

/** Pessoa ou empresa mínima, criada na hora de cadastrar um vínculo (ex.: o pai de um sócio). */
export const clienteRapidoSchema = z
  .object({
    tipo: z.enum(chaves(TIPOS_CLIENTE)),
    nome: z.string().trim().min(2, 'Informe o nome.').max(200),
    documento: documentoOpcional,
  })
  .superRefine((c, ctx) => {
    if (c.documento) {
      const ok = c.tipo === 'pf' ? cpfValido(c.documento) : cnpjValido(c.documento)
      if (!ok)
        ctx.addIssue({
          code: 'custom',
          path: ['documento'],
          message: c.tipo === 'pf' ? 'CPF inválido.' : 'CNPJ inválido.',
        })
    }
  })

/**
 * Corretores marcados no formulário do cliente. `null` quando o formulário não tem a lista
 * (aí os vínculos não mudam); ids inválidos ou repetidos são ignorados.
 */
export function lerCorretoresDoForm(formData: FormData): string[] | null {
  if (formData.get('corretores_presentes') !== '1') return null
  const ids = formData
    .getAll('corretores')
    .filter((v): v is string => typeof v === 'string' && z.uuid().safeParse(v).success)
  return [...new Set(ids)]
}

// ------------------------------------------------------------------------------------
// Pessoas incluídas nos aniversários (Módulo 24.1)
// ------------------------------------------------------------------------------------
export const pessoaAniversarioSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  data_nascimento: dataOpcional.refine((v) => !!v, 'Informe a data de nascimento.'),
  telefone: telefoneOpcional,
  email: emailOpcional,
  relacao: textoOpcional(120),
  observacoes: textoOpcional(500),
})
