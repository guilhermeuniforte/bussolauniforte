import 'server-only'
import { z } from 'zod'
import { competenciaDoMes } from '@/features/faturamento/periodo'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { RAMOS, type TipoDocumentoPedido } from './documentos'

// Ferramentas do Jarvis com IA (Módulo 15.1). Só leitura, com a sessão de quem perguntou (RLS).
// Criar tarefa/compromisso é só PROPOSTA: a tela mostra para conferir e a pessoa confirma.
// Para economizar e proteger dados (LGPD), não vão CPF/CNPJ nem documentos.

type Supabase = Awaited<ReturnType<typeof criarClienteServidor>>

export const LIMITE_RESULTADO = 12_000

export type Proposta =
  | { tipo: 'tarefa'; titulo: string; prazo: string | null; hora: string | null }
  | {
      tipo: 'compromisso'
      titulo: string
      tipoCompromisso: 'reuniao' | 'visita' | 'ligacao' | 'evento'
      data: string | null
      hora: string | null
    }
  | { tipo: 'abrir'; href: string }
  | {
      tipo: 'documento'
      documento: TipoDocumentoPedido
      cliente: string
      ramo: string | null
    }

export type Ferramenta = {
  nome: string
  descricao: string
  entrada: z.ZodType
  proposta?: boolean
  executar: (supabase: Supabase, entrada: never) => Promise<unknown>
}

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato aaaa-mm-dd.')
const hora = z.string().regex(/^\d{2}:\d{2}$/, 'Hora no formato hh:mm.')
const termo = z.string().trim().min(2).max(80)

/** Lista de nomes dos corretores de cada cliente. */
async function corretoresDe(supabase: Supabase, clientes: string[]) {
  if (!clientes.length) return new Map<string, string>()
  const { data: linhas } = await supabase
    .from('cliente_corretores')
    .select('cliente_id, corretores(nome)')
    .in('cliente_id', clientes)
  const mapa = new Map<string, string[]>()
  for (const l of (linhas ?? []) as unknown as {
    cliente_id: string
    corretores: { nome: string } | null
  }[]) {
    if (l.corretores) mapa.set(l.cliente_id, [...(mapa.get(l.cliente_id) ?? []), l.corretores.nome])
  }
  return new Map([...mapa].map(([k, v]) => [k, v.join(', ')]))
}

export function criarFerramentas(comando: (frase: string) => Promise<unknown>): Ferramenta[] {
  return [
    {
      nome: 'comando',
      descricao:
        'Executa um comando pronto do sistema e devolve o resultado. Use para: "resumo do dia", ' +
        '"minhas tarefas de hoje" / "tarefas atrasadas" / "tarefas da semana", "agenda de hoje" / ' +
        '"agenda da semana", "renovações do mês" / "renovações da semana", "parcelas atrasadas", ' +
        '"sinistros abertos", "oportunidades", "comissão do mês", "metas".',
      entrada: z.object({ frase: z.string().trim().min(2).max(200) }),
      executar: async (_s, e: { frase: string }) => comando(e.frase),
    },
    {
      nome: 'buscar_clientes',
      descricao:
        'Procura clientes pelo nome (parte do nome serve). Devolve id, nome, situação (ativo, ' +
        'inativo, prospect), cidade e corretores. Use o id em detalhes_cliente.',
      entrada: z.object({
        termo,
        situacao: z.enum(['ativo', 'inativo', 'prospect']).optional(),
      }),
      executar: async (s, e: { termo: string; situacao?: string }) => {
        let q = s
          .from('clientes')
          .select('id, nome, nome_fantasia, status, cidade, uf')
          .or(
            `nome.ilike.%${e.termo.replace(/[%,()]/g, ' ')}%,nome_fantasia.ilike.%${e.termo.replace(/[%,()]/g, ' ')}%`,
          )
          .order('nome')
          .limit(15)
        if (e.situacao) q = q.eq('status', e.situacao)
        const { data: linhas, error } = await q
        if (error) throw new Error('Não consegui buscar clientes.')
        const cor = await corretoresDe(
          s,
          (linhas ?? []).map((l) => l.id),
        )
        return (linhas ?? []).map((l) => ({ ...l, corretores: cor.get(l.id) ?? null }))
      },
    },
    {
      nome: 'detalhes_cliente',
      descricao:
        'Tudo de um cliente pelo id: apólices (seguradora com os telefones de assistência 24h, ramo, ' +
        'número, vigência, prêmio, comissão), renovações, sinistros abertos e casos em andamento. ' +
        'Para "assistência 24h", "0800", "guincho" ou "socorro" do seguro do cliente, responda com ' +
        'os telefones da seguradora de cada apólice vigente. Link da ficha: /clientes/<id>.',
      entrada: z.object({ cliente_id: z.uuid() }),
      executar: async (s, e: { cliente_id: string }) => {
        const [
          { data: cliente },
          { data: apolices, error: erroApolices },
          { data: sinistros },
          { data: andamentos },
        ] = await Promise.all([
          s
            .from('clientes')
            .select(
              'id, nome, nome_fantasia, tipo, status, cidade, uf, email, telefone, cliente_desde',
            )
            .eq('id', e.cliente_id)
            .maybeSingle(),
          s
            .from('apolices')
            .select(
              'id, numero_apolice, tipo, inicio_vigencia, fim_vigencia, premio_total, percentual_comissao, cancelada_em, seguradoras(nome, telefones_uteis(descricao, numero, ordem)), ramos(nome), renovacoes!renovacoes_apolice_id_fkey(etapa)',
            )
            .eq('cliente_id', e.cliente_id)
            .order('fim_vigencia', { ascending: false })
            .limit(40),
          s
            .from('sinistros')
            .select('id, numero_sinistro, etapa, data_ocorrencia, descricao')
            .eq('cliente_id', e.cliente_id)
            .is('concluido_em', null)
            .limit(10),
          s
            .from('andamentos')
            .select('id, tipo, titulo, situacao, ultimo_movimento_em')
            .eq('cliente_id', e.cliente_id)
            .eq('situacao', 'aberto')
            .order('ultimo_movimento_em', { ascending: false })
            .limit(10),
        ])
        if (!cliente) return { erro: 'Cliente não encontrado (ou sem acesso).' }
        // Não esconder falha de consulta como "sem apólice".
        if (erroApolices) throw new Error('Não consegui buscar as apólices do cliente.')
        const cor = await corretoresDe(s, [cliente.id])
        return {
          cliente: { ...cliente, corretores: cor.get(cliente.id) ?? null },
          apolices,
          sinistros_abertos: (sinistros ?? []).map((x) => ({
            ...x,
            descricao: x.descricao?.slice(0, 200) ?? null,
          })),
          em_andamento: andamentos,
        }
      },
    },
    {
      nome: 'buscar_apolices',
      descricao:
        'Lista apólices não canceladas filtrando por seguradora, ramo, número ou vencimento. ' +
        'Devolve cliente, seguradora, ramo, número, tipo (individual, frota, aberta_averbavel), ' +
        'vigência, prêmio, % de comissão e telefones de assistência 24h da seguradora. ' +
        'Link: /apolices/<id>.',
      entrada: z.object({
        seguradora: z.string().trim().max(60).optional(),
        ramo: z.string().trim().max(60).optional(),
        numero: z.string().trim().max(40).optional(),
        vence_de: data.optional(),
        vence_ate: data.optional(),
      }),
      executar: async (
        s,
        e: {
          seguradora?: string
          ramo?: string
          numero?: string
          vence_de?: string
          vence_ate?: string
        },
      ) => {
        let q = s
          .from('apolices')
          .select(
            'id, numero_apolice, tipo, inicio_vigencia, fim_vigencia, premio_total, percentual_comissao, clientes!inner(id, nome), seguradoras!inner(nome, telefones_uteis(descricao, numero, ordem)), ramos!inner(nome)',
          )
          .is('cancelada_em', null)
          .order('fim_vigencia')
          .limit(60)
        if (e.seguradora) q = q.ilike('seguradoras.nome', `%${e.seguradora}%`)
        if (e.ramo) q = q.ilike('ramos.nome', `%${e.ramo}%`)
        if (e.numero) q = q.ilike('numero_apolice', `%${e.numero}%`)
        if (e.vence_de) q = q.gte('fim_vigencia', e.vence_de)
        if (e.vence_ate) q = q.lte('fim_vigencia', e.vence_ate)
        const { data: linhas, error } = await q
        if (error) throw new Error('Não consegui buscar apólices.')
        return linhas
      },
    },
    {
      nome: 'assistencia_24h',
      descricao:
        'Telefones de assistência 24h ("0800", guincho, socorro) e outros telefones úteis de uma seguradora, ' +
        'pelo nome (parte do nome serve). Para o seguro de um cliente, use detalhes_cliente, que ' +
        'já traz os telefones da seguradora de cada apólice.',
      entrada: z.object({ seguradora: z.string().trim().min(2).max(60) }),
      executar: async (s, e: { seguradora: string }) => {
        const { data: linhas, error } = await s
          .from('seguradoras')
          .select('nome, telefones_uteis(descricao, numero, ordem)')
          .ilike('nome', `%${e.seguradora.replace(/[%,()]/g, ' ')}%`)
          .limit(5)
        if (error) throw new Error('Não consegui buscar os telefones da seguradora.')
        return linhas
      },
    },
    {
      nome: 'renovacoes_proximas',
      descricao:
        'Apólices que vencem nos próximos N dias (até 366), da mais próxima à mais distante, com ' +
        'etapa da renovação, corretores e último andamento.',
      entrada: z.object({ dias: z.number().int().min(1).max(366).default(90) }),
      executar: async (s, e: { dias: number }) => {
        const { data: linhas, error } = await s.rpc('renovacoes_proximas', { p_dias: e.dias })
        if (error) throw new Error('Não consegui ler as renovações.')
        return (linhas ?? []).map((l) => ({
          cliente: l.cliente_nome,
          cliente_id: l.cliente_id,
          ramo: l.ramo,
          seguradora: l.seguradora,
          numero: l.numero_apolice,
          vence: l.fim_vigencia,
          dias: l.dias,
          etapa: l.etapa,
          corretores: l.corretores,
          ultimo: l.ultimo_resumo,
        }))
      },
    },
    {
      nome: 'faturas_do_mes',
      descricao:
        'Faturas das apólices de transporte (abertas/averbáveis) de um mês de envio (aaaa-mm; a ' +
        'fatura de dezembro é a das averbações de novembro). Situação: pendente (falta enviar), ' +
        'enviada ou dispensada (sem movimento). Valores em R$.',
      entrada: z.object({
        mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês no formato aaaa-mm.'),
        situacao: z.enum(['pendente', 'enviada', 'dispensada']).optional(),
      }),
      executar: async (s, e: { mes: string; situacao?: string }) => {
        const { data: linhas, error } = await s.rpc('faturas_do_mes', {
          p_competencia: competenciaDoMes(e.mes),
        })
        if (error) throw new Error('Não consegui ler as faturas.')
        return (linhas ?? [])
          .filter((l) => !e.situacao || l.situacao === e.situacao)
          .map((l) => ({
            cliente: l.cliente_nome,
            cliente_id: l.cliente_id,
            numero: l.numero_apolice,
            seguradora: l.seguradora,
            ramo: l.ramo,
            corretores: l.corretores,
            situacao: l.situacao,
            enviada_em: l.enviada_em,
            valor: l.valor,
          }))
      },
    },
    {
      nome: 'em_andamento',
      descricao:
        'Casos abertos em andamento (endosso, renovação, cotação ou sinistro) com o resumo do ' +
        'último movimento. Link: /andamentos.',
      entrada: z.object({
        tipo: z.enum(['endosso', 'renovacao', 'cotacao', 'sinistro']).optional(),
      }),
      executar: async (s, e: { tipo?: string }) => {
        let q = s
          .from('andamentos')
          .select(
            'id, tipo, titulo, ultimo_movimento_em, clientes(nome), andamento_movimentos(resumo, quando)',
          )
          .eq('situacao', 'aberto')
          .order('ultimo_movimento_em', { ascending: false })
          .limit(40)
        if (e.tipo) q = q.eq('tipo', e.tipo)
        const { data: linhas, error } = await q
        if (error) throw new Error('Não consegui ler os casos em andamento.')
        return (linhas ?? []).map((l) => {
          const movs = (
            (l.andamento_movimentos ?? []) as { resumo: string; quando: string }[]
          ).sort((a, b) => b.quando.localeCompare(a.quando))
          return {
            tipo: l.tipo,
            titulo: l.titulo,
            cliente: (l.clientes as { nome: string } | null)?.nome ?? null,
            ultimo_em: l.ultimo_movimento_em,
            ultimo: movs[0]?.resumo?.slice(0, 200) ?? null,
            movimentos: movs.length,
          }
        })
      },
    },
    {
      nome: 'propor_tarefa',
      descricao:
        'Prepara uma tarefa para a pessoa conferir e confirmar na tela (não grava sozinha). ' +
        'Prazo aaaa-mm-dd e hora hh:mm são opcionais.',
      entrada: z.object({
        titulo: z.string().trim().min(2).max(200),
        prazo: data.nullish(),
        hora: hora.nullish(),
      }),
      proposta: true,
      executar: async (_s, e: { titulo: string; prazo?: string | null; hora?: string | null }) => ({
        tipo: 'tarefa',
        titulo: e.titulo,
        prazo: e.prazo ?? null,
        hora: e.hora ?? null,
      }),
    },
    {
      nome: 'propor_compromisso',
      descricao:
        'Prepara um compromisso na agenda para a pessoa conferir e confirmar (não grava sozinho).',
      entrada: z.object({
        titulo: z.string().trim().min(2).max(200),
        tipo: z.enum(['reuniao', 'visita', 'ligacao', 'evento']).default('reuniao'),
        data: data.nullish(),
        hora: hora.nullish(),
      }),
      proposta: true,
      executar: async (
        _s,
        e: {
          titulo: string
          tipo: 'reuniao' | 'visita' | 'ligacao' | 'evento'
          data?: string | null
          hora?: string | null
        },
      ) => ({
        tipo: 'compromisso',
        titulo: e.titulo,
        tipoCompromisso: e.tipo,
        data: e.data ?? null,
        hora: e.hora ?? null,
      }),
    },
    {
      nome: 'enviar_documento',
      descricao:
        'Mostra na tela o arquivo da apólice (ou boleto, proposta, endosso) de um cliente, para ' +
        'abrir, baixar ou compartilhar. Use quando pedirem para enviar, mandar, passar ou ver o ' +
        'PDF/documento do seguro de alguém. O sistema acha o cliente, a apólice vigente do ramo e ' +
        'o arquivo, e pergunta na tela se houver mais de um. Ramos: ' +
        Object.keys(RAMOS).join(', ') +
        '.',
      entrada: z.object({
        cliente: termo,
        documento: z.enum(['apolice', 'boleto', 'proposta', 'endosso']).default('apolice'),
        ramo: z
          .string()
          .refine((r) => r in RAMOS, 'Ramo da lista.')
          .nullish(),
      }),
      proposta: true,
      executar: async (
        _s,
        e: { cliente: string; documento: TipoDocumentoPedido; ramo?: string | null },
      ) => ({
        tipo: 'documento',
        documento: e.documento,
        cliente: e.cliente,
        ramo: e.ramo ?? null,
      }),
    },
    {
      nome: 'abrir_tela',
      descricao:
        'Abre uma tela do sistema. Exemplos: /clientes/<id>, /apolices/<id>, /renovacoes, ' +
        '/faturamento, /andamentos, /sinistros, /agenda, /tarefas, /financeiro, /comercial.',
      entrada: z.object({
        href: z.string().regex(/^\/[a-z0-9/_?=&-]*$/i, 'Caminho do sistema, começando por /.'),
      }),
      proposta: true,
      executar: async (_s, e: { href: string }) => ({ tipo: 'abrir', href: e.href }),
    },
  ]
}

export function sistemaJarvis(p: { nome: string; hoje: string; papel: string }) {
  return [
    'Você é o Jarvis, assistente do Bússola, o sistema da corretora de seguros que trabalha em',
    'co-corretagem com a Uniforte Seguros (transporte de cargas, auto, frota, vida, empresarial,',
    'garantia, consórcio, crédito etc.).',
    `Quem está falando: ${p.nome} (${p.papel}). Hoje é ${p.hoje} (fuso de São Paulo).`,
    '',
    'Regras:',
    '- Responda em português do Brasil, curto e direto. Datas dd/mm/aaaa, valores R$ 1.234,56.',
    '- Use as ferramentas para consultar o sistema. Nunca invente números, clientes ou apólices:',
    '  se a ferramenta não trouxe, diga que não encontrou.',
    '- "0800", "guincho" e "socorro" de um cliente ou seguradora = telefone de assistência 24h:',
    '  busque o cliente, veja as apólices vigentes (detalhes_cliente) e responda com os telefones',
    '  da seguradora de cada uma.',
    '- Prêmio (pago pelo cliente à seguradora) e comissão (receita da corretora) são coisas',
    '  diferentes; não misture.',
    '- Para criar tarefa ou compromisso use propor_tarefa/propor_compromisso: a pessoa confere e',
    '  confirma na tela. Você não grava, não altera e não apaga nada sozinho.',
    '- Para enviar/mandar o PDF da apólice, boleto, proposta ou endosso de um cliente, use',
    '  enviar_documento: a tela mostra o arquivo e pergunta se houver mais de um.',
    '- Para abrir uma tela, use abrir_tela. Ao citar um cliente, pode indicar o link /clientes/<id>.',
    '- Listas longas: mostre os principais (até 10) e diga quantos são no total.',
    '- Texto simples, sem tabelas Markdown; use "•" para listas.',
  ].join('\n')
}
