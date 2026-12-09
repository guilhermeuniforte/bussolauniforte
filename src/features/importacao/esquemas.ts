import { z } from 'zod'

const uuid = z.uuid()
const textoOpc = (max: number) => z.string().trim().max(max).nullable()
const dataIso = z.iso.date()
const num = z.number().finite()

export const TAMANHO_BLOCO = 25
export const MAX_LINHAS = 5000

export const pedidoContextoSchema = z.object({
  documentos: z.array(z.string().regex(/^[0-9A-Z]{11}$|^[0-9A-Z]{14}$/)).max(MAX_LINHAS),
  emails: z.array(z.string().max(320)).max(MAX_LINHAS),
  numeros: z.array(z.string().max(60)).max(MAX_LINHAS),
})

const clienteSchema = z.object({
  tipo: z.enum(['pf', 'pj']),
  nome: z.string().trim().min(2).max(200),
  documento: z
    .string()
    .regex(/^[0-9A-Z]{11}$|^[0-9A-Z]{14}$/)
    .nullable(),
  data_nascimento: dataIso.nullable(),
  profissao: textoOpc(120),
  email: textoOpc(320),
  telefone: textoOpc(30),
  cep: textoOpc(9),
  logradouro: textoOpc(200),
  numero: textoOpc(30),
  complemento: textoOpc(120),
  bairro: textoOpc(120),
  cidade: textoOpc(120),
  uf: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
  observacoes: textoOpc(1000),
})

const corretoresSchema = z
  .array(z.object({ corretor_id: uuid, percentual: num.min(0).max(100) }))
  .min(1)
  .max(10)

export const itemImportacaoSchema = z.discriminatedUnion('tipo', [
  z.object({
    linha: z.int().min(1),
    tipo: z.literal('apolice'),
    cliente: clienteSchema,
    apolice: z.object({
      seguradora_id: uuid,
      ramo_id: uuid,
      parceiro_id: uuid.nullable(),
      numero_apolice: z.string().trim().min(1).max(60),
      tipo: z.enum(['individual', 'aberta_averbavel']),
      inicio_vigencia: dataIso,
      fim_vigencia: dataIso,
      premio_liquido: num.min(0),
      percentual_iof: num.min(0).max(100),
      iof: num.min(0),
      forma_pagamento: z.enum(['boleto', 'debito', 'cartao', 'carne', 'pix', 'outro']),
      qtd_parcelas: z.int().min(1).max(99),
      percentual_comissao: num.min(0).max(100),
      percentual_parceiro: num.min(0).max(100),
      observacoes: z.string().max(3000),
    }),
    corretores: corretoresSchema,
    veiculo: z
      .object({
        descricao: z.string().trim().min(2).max(200),
        placa: z
          .string()
          .regex(/^[A-Z]{3}[0-9][0-9A-Z][0-9]{2}$/)
          .nullable(),
      })
      .nullable(),
  }),
  z.object({
    linha: z.int().min(1),
    tipo: z.literal('consorcio'),
    cliente: clienteSchema,
    consorcio: z.object({
      numero_contrato: z.string().trim().min(1).max(60),
      instituicao_id: uuid.nullable(),
      instituicao_nome: z.string().trim().min(2).max(120),
      produto_id: uuid.nullable(),
      produto_nome: z.string().trim().min(2).max(120),
      valor_carta: num.positive(),
      prazo_meses: z.int().min(1).max(600).nullable(),
      data_contratacao: dataIso,
      percentual_comissao: num.min(0).max(100),
      meses_comissao: z.int().min(1).max(60),
      percentual_parceiro: num.min(0).max(100),
      observacoes: z.string().max(3000),
    }),
    corretores: corretoresSchema,
    veiculo: z.null(),
  }),
])

export const iniciarSchema = z.object({
  arquivo: z.string().trim().min(1).max(200),
  opcoes: z.object({ vencidas_pagas: z.boolean() }),
  dePara: z
    .array(
      z.object({
        tipo: z.enum(['seguradora', 'ramo', 'corretor', 'instituicao']),
        origem: z.string().trim().min(1).max(200),
        acao: z.enum(['mapear', 'parceiro']),
        destino_id: uuid.nullable(),
      }),
    )
    .max(500),
})

export const blocoSchema = z.object({
  importacaoId: uuid,
  itens: z.array(itemImportacaoSchema).min(1).max(TAMANHO_BLOCO),
  opcoes: z.object({ vencidas_pagas: z.boolean() }),
})

export const linhaRelatorioSchema = z.object({
  linha: z.int().min(1),
  cliente: z.string().max(200),
  numero: z.string().max(60),
  situacao: z.enum(['importada', 'pulada', 'pendente', 'fora']),
  motivo: z.string().max(500).nullable(),
})
export type LinhaRelatorio = z.infer<typeof linhaRelatorioSchema>

export const encerrarSchema = z.object({
  importacaoId: uuid,
  ok: z.boolean(),
  erro: z.string().max(1000).nullable(),
  totais: z.record(z.string(), z.int().min(0)),
  relatorio: z.array(linhaRelatorioSchema).max(MAX_LINHAS),
})
