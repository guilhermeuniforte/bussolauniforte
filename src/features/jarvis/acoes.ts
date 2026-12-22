'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import type { TomStatus } from '@/components/ui/badge'
import { compromissoSchema, intervaloCompromisso, tarefaSchema } from '@/features/agenda/esquemas'
import { todosOsTelefones } from '@/features/telefones/dados'
import { resolverDocumento, type ArquivoJarvis, type OpcaoJarvis } from './documentos-servidor'
import { filtrarTelefones, linkLigar } from '@/features/telefones/esquemas'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { infoIndicador, formatarValorMeta } from '@/features/metas/componentes/formato'
import { sincronizarSeConectado } from '@/integrations/email/outlook/sincronizar'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { historicoSchema, perguntarIA, situacaoIA, type HistoricoJarvis } from './ia'
import {
  EXEMPLOS,
  aplicarAtalho,
  deveUsarIA,
  hojeSP,
  interpretar,
  normalizar,
  somarDias,
  type Intencao,
} from './interpretar'

export type ItemResposta = {
  titulo: string
  detalhe?: string
  href?: string
  selo?: { texto: string; tom: TomStatus }
}

export type Resposta =
  | {
      tipo: 'lista'
      entendi: string
      texto?: string
      itens: ItemResposta[]
      vazio: string
      verTudo?: string
    }
  | {
      tipo: 'texto'
      entendi: string
      texto: string
      itens?: ItemResposta[]
      verTudo?: string
      /** Resposta escrita pela IA (Módulo 15.1). */
      ia?: boolean
    }
  | { tipo: 'navegar'; entendi: string; href: string }
  | {
      tipo: 'confirmar_tarefa'
      entendi: string
      dados: { titulo: string; prazo: string | null; hora: string | null }
    }
  | {
      tipo: 'confirmar_compromisso'
      entendi: string
      dados: { titulo: string; tipo: string; data: string | null; hora: string | null }
    }
  | { tipo: 'ajuda'; entendi: string; exemplos: string[] }
  /** Arquivos para abrir, baixar ou compartilhar (Módulo 48). */
  | { tipo: 'arquivos'; entendi: string; texto?: string; arquivos: ArquivoJarvis[] }
  /** Pergunta com botões; cada botão manda um comando ao Jarvis. */
  | { tipo: 'escolher'; entendi: string; texto: string; opcoes: OpcaoJarvis[] }
  | { tipo: 'nao_entendi'; entendi: string; sugestoes: string[]; aviso?: string }

const ETAPAS_ABERTAS_RENOVACAO = ['a_iniciar', 'em_cotacao', 'proposta_enviada']
const ETAPAS_FINAIS_SINISTRO = ['indenizado', 'negado', 'encerrado']
const ddmm = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7)
const hora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso))
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Meses (aaaa-mm-01) entre duas datas, para consultas por mês. */
function meses(de: string, ate: string) {
  const lista: string[] = []
  let m = `${de.slice(0, 7)}-01`
  while (m <= ate && lista.length < 13) {
    lista.push(m)
    const [a, mes] = m.split('-').map(Number) as [number, number]
    m = mes === 12 ? `${a + 1}-01-01` : `${a}-${String(mes + 1).padStart(2, '0')}-01`
  }
  return lista
}

/** Interpreta e executa um comando do Jarvis com a sessão de quem pediu (o RLS vale). */
export async function executarComando(
  frase: string,
  opcoes: { semRegistro?: boolean } = {},
): Promise<Resposta> {
  const perfil = await obterUsuarioAtual()
  const texto = frase.slice(0, 300)
  const supabase = await criarClienteServidor()
  const hoje = hojeSP()

  const { data: atalhos } = await supabase
    .from('jarvis_atalhos')
    .select('id, frase_normalizada, comando, usuario_id')
    .limit(500)
  // Os pessoais vencem os da equipe com a mesma frase (vêm primeiro).
  const ordenados = [...(atalhos ?? [])].sort(
    (a, b) => Number(!a.usuario_id) - Number(!b.usuario_id),
  )
  const { frase: comando, atalho } = aplicarAtalho(texto, ordenados)
  if (atalho) await supabase.rpc('jarvis_usar_atalho', { p_id: atalho.id })

  const intencao: Intencao = interpretar(comando, hoje)
  const prefixo = atalho ? `“${texto.trim()}” → ` : ''

  switch (intencao.tipo) {
    case 'ajuda':
      return { tipo: 'ajuda', entendi: 'O que eu sei fazer', exemplos: EXEMPLOS }

    case 'navegar':
      return { tipo: 'navegar', entendi: `${prefixo}Abrir ${intencao.rotulo}`, href: intencao.href }

    case 'criar_tarefa':
      return {
        tipo: 'confirmar_tarefa',
        entendi: `${prefixo}Criar tarefa`,
        dados: { titulo: intencao.titulo, prazo: intencao.prazo, hora: intencao.hora },
      }

    case 'criar_compromisso':
      return {
        tipo: 'confirmar_compromisso',
        entendi: `${prefixo}Marcar compromisso`,
        dados: {
          titulo: intencao.titulo,
          tipo: intencao.tipoCompromisso,
          data: intencao.data,
          hora: intencao.hora,
        },
      }

    case 'resumo': {
      const { data } = await supabase.rpc('painel_inicio')
      const p = (data ?? {}) as Record<
        string,
        number | { titulo: string; inicio: string; dia_inteiro: boolean; id: string }[]
      >
      const compromissos =
        (p.compromissos as {
          id: string
          titulo: string
          inicio: string
          dia_inteiro: boolean
        }[]) ?? []
      const nome = perfil.nome?.split(' ')[0] ?? ''
      const partes = [
        plural(compromissos.length, 'compromisso hoje', 'compromissos hoje'),
        plural(
          Number(p.tarefas_hoje ?? 0) + Number(p.tarefas_atrasadas ?? 0),
          'tarefa para hoje',
          'tarefas para hoje',
        ),
        Number(p.tarefas_atrasadas ?? 0) ? `${p.tarefas_atrasadas} atrasada(s)` : null,
        plural(Number(p.renovacoes_30d ?? 0), 'renovação em 30 dias', 'renovações em 30 dias'),
        Number(p.parcelas_atrasadas ?? 0)
          ? plural(Number(p.parcelas_atrasadas), 'parcela em atraso', 'parcelas em atraso')
          : null,
      ].filter(Boolean)
      return {
        tipo: 'texto',
        entendi: `${prefixo}Resumo do dia`,
        texto: `${nome ? `Olá, ${nome}! ` : ''}Você tem ${partes.join(', ')}.`,
        itens: compromissos.map((c) => ({
          titulo: c.titulo,
          detalhe: c.dia_inteiro ? 'Dia todo' : hora(c.inicio),
          href: `/agenda/${c.id}`,
        })),
        verTudo: '/',
      }
    }

    case 'renovacoes': {
      const { de, ate, rotulo } = intencao.periodo
      const listas = await Promise.all(
        meses(de, ate).map((m) => supabase.rpc('buscar_renovacoes', { p_mes: m })),
      )
      const itens = listas
        .flatMap((r) => r.data ?? [])
        .filter(
          (r) =>
            r.data_vencimento >= de &&
            r.data_vencimento <= ate &&
            ETAPAS_ABERTAS_RENOVACAO.includes(r.etapa),
        )
        .sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
      return {
        tipo: 'lista',
        entendi: `${prefixo}Renovações que vencem ${rotulo}`,
        texto: itens.length
          ? plural(itens.length, 'renovação em aberto', 'renovações em aberto')
          : undefined,
        itens: itens.slice(0, 15).map((r) => ({
          titulo: r.cliente_nome,
          detalhe: [r.ramo, r.seguradora, r.numero_apolice].filter(Boolean).join(' · '),
          href: `/renovacoes/${r.id}`,
          selo: {
            texto: ddmm(r.data_vencimento),
            tom: r.dias < 0 ? 'erro' : r.dias <= 15 ? 'atencao' : 'neutro',
          },
        })),
        vazio: `Nenhuma renovação em aberto vencendo ${rotulo}.`,
        verTudo: '/renovacoes',
      }
    }

    case 'parcelas_atrasadas': {
      const { data } = await supabase.rpc('buscar_parcelas', { p_status: 'atrasada', p_limite: 50 })
      const itens = data ?? []
      const total = itens.reduce((t, p) => t + Number(p.valor), 0)
      return {
        tipo: 'lista',
        entendi: `${prefixo}Parcelas em atraso`,
        texto: itens.length
          ? `${plural(itens.length, 'parcela', 'parcelas')}, ${formatarMoeda(total)} no total.`
          : undefined,
        itens: itens.slice(0, 15).map((p) => ({
          titulo: p.cliente_nome,
          detalhe: `Parcela ${p.numero}/${p.qtd} · ${p.seguradora} · ${formatarMoeda(Number(p.valor))}`,
          href: `/apolices/${p.apolice_id}`,
          selo: { texto: ddmm(p.vencimento), tom: 'erro' },
        })),
        vazio: 'Nenhuma parcela em atraso. 🎉',
        verTudo: '/financeiro/parcelas',
      }
    }

    case 'tarefas': {
      let q = supabase
        .from('tarefas')
        .select('id, titulo, prazo, hora, prioridade, clientes(nome)')
        .eq('responsavel_id', perfil.id)
        .in('status', ['aberta', 'em_andamento'])
        .order('prazo', { ascending: true, nullsFirst: false })
        .limit(20)
      const rotulo = {
        hoje: 'para hoje',
        atrasadas: 'atrasadas',
        semana: 'desta semana',
        todas: 'em aberto',
      }[intencao.filtro]
      if (intencao.filtro === 'hoje') q = q.lte('prazo', hoje)
      if (intencao.filtro === 'atrasadas') q = q.lt('prazo', hoje)
      if (intencao.filtro === 'semana') q = q.lte('prazo', somarDias(hoje, 7))
      const { data } = await q
      return {
        tipo: 'lista',
        entendi: `${prefixo}Suas tarefas ${rotulo}`,
        itens: (data ?? []).map((t) => ({
          titulo: t.titulo,
          detalhe: [t.clientes?.nome, t.hora?.slice(0, 5)].filter(Boolean).join(' · ') || undefined,
          href: '/agenda',
          selo: t.prazo
            ? {
                texto: t.prazo < hoje ? `Atrasada ${ddmm(t.prazo)}` : ddmm(t.prazo),
                tom: t.prazo < hoje ? 'erro' : 'neutro',
              }
            : undefined,
        })),
        vazio: `Nenhuma tarefa ${rotulo}.`,
        verTudo: '/agenda',
      }
    }

    case 'agenda': {
      const { de, ate, rotulo } = intencao.periodo
      const inicio = `${de}T00:00:00-03:00`
      const fim = `${ate}T23:59:59-03:00`
      const [donos, participando] = await Promise.all([
        supabase
          .from('compromissos')
          .select('id, titulo, inicio, dia_inteiro, local, cancelado')
          .eq('dono_id', perfil.id)
          .lte('inicio', fim)
          .gte('fim', inicio)
          .eq('cancelado', false)
          .order('inicio')
          .limit(30),
        supabase
          .from('compromisso_participantes')
          .select('compromissos!inner(id, titulo, inicio, fim, dia_inteiro, local, cancelado)')
          .eq('usuario_id', perfil.id)
          .lte('compromissos.inicio', fim)
          .gte('compromissos.fim', inicio)
          .eq('compromissos.cancelado', false)
          .limit(30),
      ])
      const todos = [
        ...(donos.data ?? []),
        ...(participando.data ?? []).map((p) => p.compromissos).filter(Boolean),
      ] as {
        id: string
        titulo: string
        inicio: string
        dia_inteiro: boolean
        local: string | null
      }[]
      const unicos = [...new Map(todos.map((c) => [c.id, c])).values()].sort((a, b) =>
        a.inicio.localeCompare(b.inicio),
      )
      const variosDias = de !== ate
      return {
        tipo: 'lista',
        entendi: `${prefixo}Sua agenda ${rotulo}`,
        itens: unicos.map((c) => ({
          titulo: c.titulo,
          detalhe: c.local ?? undefined,
          href: `/agenda/${c.id}`,
          selo: {
            texto: `${variosDias ? `${formatarData(c.inicio).slice(0, 5)} ` : ''}${c.dia_inteiro ? 'Dia todo' : hora(c.inicio)}`,
            tom: 'destaque',
          },
        })),
        vazio: `Nada na agenda ${rotulo}.`,
        verTudo: '/agenda',
      }
    }

    case 'sinistros': {
      const { data } = await supabase.rpc('buscar_sinistros', {})
      const abertos = (data ?? []).filter((s) => !ETAPAS_FINAIS_SINISTRO.includes(s.etapa))
      return {
        tipo: 'lista',
        entendi: `${prefixo}Sinistros em andamento`,
        texto: abertos.length
          ? plural(abertos.length, 'sinistro em andamento', 'sinistros em andamento')
          : undefined,
        itens: abertos.slice(0, 15).map((s) => ({
          titulo: s.cliente_nome,
          detalhe: [s.tipo, s.seguradora, s.responsavel].filter(Boolean).join(' · '),
          href: `/sinistros/${s.id}`,
          selo: { texto: s.etapa.replace('_', ' '), tom: 'atencao' },
        })),
        vazio: 'Nenhum sinistro em andamento.',
        verTudo: '/sinistros',
      }
    }

    case 'divergencias': {
      const { data } = await supabase.rpc('faturas_divergentes', { p_conferidas: false })
      const lista = data ?? []
      return {
        tipo: 'lista',
        entendi: `${prefixo}Faturas fora do padrão`,
        texto: lista.length
          ? plural(lista.length, 'fatura para conferir', 'faturas para conferir')
          : undefined,
        itens: lista.slice(0, 15).map((f) => ({
          titulo: `${f.cliente_nome} · ${f.ramo}`,
          detalhe: `${f.competencia.slice(5, 7)}/${f.competencia.slice(0, 4)}: ${formatarMoeda(Number(f.valor))} — o normal é ${formatarMoeda(Number(f.referencia ?? 0))}`,
          href: `/apolices/${f.apolice_id}`,
        })),
        vazio: 'Nenhuma fatura fora do padrão para conferir.',
        verTudo: '/faturamento?aba=divergencias',
      }
    }

    case 'telefones': {
      const todos = await todosOsTelefones(supabase)
      const achados = filtrarTelefones(todos, intencao.termo)
      return {
        tipo: 'lista',
        entendi: `${prefixo}Telefones${intencao.termo ? `: ${intencao.termo}` : ' úteis'}`,
        texto: achados.length
          ? plural(achados.length, 'telefone encontrado', 'telefones encontrados')
          : undefined,
        itens: achados.slice(0, 15).map((t) => ({
          titulo: `${t.numero}`,
          detalhe: [t.seguradora ?? 'Uniforte', t.nome, t.descricao].filter(Boolean).join(' · '),
          href: linkLigar(t.numero),
        })),
        vazio:
          'Não achei esse telefone. Cadastre em Cadastros → Seguradoras ou em Configurações → Telefones úteis.',
        verTudo: '/configuracoes/telefones',
      }
    }

    case 'oportunidades': {
      const { data } = await supabase
        .from('oportunidades')
        .select('id, etapa, valor_estimado, proximo_contato, clientes(nome), ramos(nome)')
        .eq('corretor_id', perfil.id)
        .not('etapa', 'in', '(ganha,perdida)')
        .order('proximo_contato', { ascending: true, nullsFirst: false })
        .limit(15)
      return {
        tipo: 'lista',
        entendi: `${prefixo}Suas oportunidades em aberto`,
        itens: (data ?? []).map((o) => ({
          titulo: o.clientes?.nome ?? 'Oportunidade',
          detalhe: [
            o.ramos?.nome,
            o.valor_estimado ? formatarMoeda(Number(o.valor_estimado)) : null,
          ]
            .filter(Boolean)
            .join(' · '),
          href: `/comercial/${o.id}`,
          selo: o.proximo_contato
            ? {
                texto: `Contato ${ddmm(o.proximo_contato)}`,
                tom: o.proximo_contato < hoje ? 'erro' : 'neutro',
              }
            : undefined,
        })),
        vazio: 'Nenhuma oportunidade em aberto.',
        verTudo: '/comercial',
      }
    }

    case 'comissao_mes': {
      const inicio = `${hoje.slice(0, 7)}-01`
      const [a, m] = hoje.split('-').map(Number) as [number, number]
      const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10)
      const [prevista, recebida] = await Promise.all([
        supabase.rpc('valor_indicador', {
          p_indicador: 'comissao_prevista',
          p_usuario: perfil.id,
          p_inicio: inicio,
          p_fim: fim,
        }),
        supabase.rpc('valor_indicador', {
          p_indicador: 'comissao_recebida',
          p_usuario: perfil.id,
          p_inicio: inicio,
          p_fim: fim,
        }),
      ])
      return {
        tipo: 'texto',
        entendi: `${prefixo}Sua comissão no mês`,
        texto: `Prevista: ${formatarMoeda(Number(prevista.data ?? 0))}. Já recebida: ${formatarMoeda(Number(recebida.data ?? 0))}.`,
        verTudo: '/financeiro/extrato',
      }
    }

    case 'metas': {
      const { data } = await supabase.rpc('metas_com_progresso', {
        p_situacao: 'atuais',
        p_usuario: perfil.id,
      })
      return {
        tipo: 'lista',
        entendi: `${prefixo}Suas metas`,
        itens: (data ?? [])
          .filter((m) => m.ativa)
          .map((m) => ({
            titulo: m.titulo ?? infoIndicador(m.indicador).rotulo,
            detalhe: `${formatarValorMeta(m.indicador, Number(m.realizado))} de ${formatarValorMeta(m.indicador, Number(m.valor_alvo))}${m.usuario_id ? '' : ' · equipe'}`,
            href: '/metas',
            selo: {
              texto: `${String(Number(m.percentual)).replace('.', ',')}%`,
              tom:
                Number(m.percentual) >= 100
                  ? 'ok'
                  : Number(m.realizado) >= Number(m.esperado_hoje)
                    ? 'ok'
                    : 'atencao',
            },
          })),
        vazio: 'Nenhuma meta em andamento.',
        verTudo: '/metas',
      }
    }

    case 'documento': {
      const r = await resolverDocumento(supabase, intencao.pedido, hoje)
      return { ...r, entendi: `${prefixo}${r.entendi}` }
    }

    case 'buscar_cliente':
    case 'buscar_apolice': {
      const resultado = await buscar(intencao.termo, intencao.tipo === 'buscar_apolice')
      return { ...resultado, entendi: `${prefixo}${resultado.entendi}` }
    }

    case 'desconhecido': {
      // Sem comando reconhecido: tenta como busca de cliente/apólice antes de desistir.
      if (texto.trim().length >= 3 && texto.trim().length <= 80) {
        const r = await buscar(texto.trim(), false)
        if (r.itens.length)
          return {
            ...r,
            entendi: `Não reconheci um comando, mas encontrei isto para “${texto.trim()}”`,
          }
      }
      // Com a IA ligada, quem decide se registra é perguntarJarvis (só se a IA também falhar).
      if (!opcoes.semRegistro) await registrarNaoEntendida(texto)
      return {
        tipo: 'nao_entendi',
        entendi: 'Não entendi',
        sugestoes: EXEMPLOS.slice(0, 6),
      }
    }
  }
}

async function registrarNaoEntendida(texto: string) {
  const supabase = await criarClienteServidor()
  await supabase.rpc('jarvis_registrar_nao_entendida', {
    p_frase: texto.trim(),
    p_normalizada: normalizar(texto),
  })
}

async function buscar(
  termo: string,
  priorizarApolice: boolean,
): Promise<Extract<Resposta, { tipo: 'lista' }>> {
  const supabase = await criarClienteServidor()
  const [clientes, apolices] = await Promise.all([
    supabase.rpc('buscar_clientes', { p_termo: termo, p_limite: 8 }),
    supabase.rpc('buscar_apolices', { p_termo: termo, p_limite: 8 }),
  ])
  const itensClientes: ItemResposta[] = (clientes.data ?? []).map((c) => ({
    titulo: c.nome,
    detalhe:
      [c.documento, [c.cidade, c.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ') ||
      undefined,
    href: `/clientes/${c.id}`,
    selo: { texto: 'Cliente', tom: 'neutro' },
  }))
  const itensApolices: ItemResposta[] = (apolices.data ?? []).map((a) => ({
    titulo: `${a.numero_apolice ?? (a.numero_proposta ? `Proposta ${a.numero_proposta}` : 'Apólice')} — ${a.cliente_nome}`,
    detalhe: [a.ramo, a.seguradora].filter(Boolean).join(' · '),
    href: `/apolices/${a.id}`,
    selo: { texto: 'Apólice', tom: 'destaque' },
  }))
  return {
    tipo: 'lista',
    entendi: `Buscar “${termo}”`,
    itens: priorizarApolice
      ? [...itensApolices, ...itensClientes]
      : [...itensClientes, ...itensApolices],
    vazio: `Não encontrei clientes nem apólices para “${termo}”.`,
  }
}

// ------------------------------------------------------------------------------------
// Ações confirmadas (o Jarvis sempre mostra antes de gravar). Mesmos schemas das telas.
// ------------------------------------------------------------------------------------

export type EstadoConfirmacao = {
  ok?: boolean
  erro?: string
  campos?: Record<string, string>
  href?: string
}

export async function confirmarTarefa(formData: FormData): Promise<EstadoConfirmacao> {
  const perfil = await obterUsuarioAtual()
  const d = tarefaSchema.safeParse({
    titulo: formData.get('titulo'),
    descricao: '',
    responsavel_id: perfil.id,
    prazo: formData.get('prazo') ?? '',
    hora: formData.get('hora') ?? '',
    prioridade: 'normal',
    status: 'aberta',
    cliente_id: '',
    apolice_id: '',
    oportunidade_id: '',
    operacao_id: '',
    compromisso_id: '',
    recorrencia: 'nenhuma',
    recorrencia_ate: '',
  })
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const supabase = await criarClienteServidor()
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- o Jarvis não inclui outras pessoas
  const { participantes, ...dados } = d.data
  const { error } = await supabase.from('tarefas').insert(dados)
  if (error) return { erro: 'Não foi possível criar a tarefa. Tente de novo.' }
  revalidatePath('/agenda', 'layout')
  revalidatePath('/')
  return { ok: true, href: '/agenda' }
}

export async function confirmarCompromisso(formData: FormData): Promise<EstadoConfirmacao> {
  const perfil = await obterUsuarioAtual()
  const horaInicio = String(formData.get('hora') ?? '')
  const d = compromissoSchema.safeParse({
    titulo: formData.get('titulo'),
    tipo: formData.get('tipo'),
    dono_id: perfil.id,
    data: formData.get('data') ?? '',
    hora_inicio: horaInicio,
    hora_fim: '',
    data_fim: '',
    dia_inteiro: horaInicio ? 'false' : 'true',
    local: '',
    link: '',
    descricao: '',
    cliente_id: '',
    oportunidade_id: '',
    lembrete_minutos: horaInicio ? '15' : '',
    participantes: '[]',
  })
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const { inicio, fim } = intervaloCompromisso(d.data)
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase
    .from('compromissos')
    .insert({
      titulo: d.data.titulo,
      tipo: d.data.tipo,
      privado: d.data.tipo === 'pessoal',
      dono_id: perfil.id,
      inicio,
      fim,
      dia_inteiro: d.data.dia_inteiro,
      lembrete_minutos: d.data.lembrete_minutos,
    })
    .select('id')
    .single()
  if (error || !data) return { erro: 'Não foi possível marcar. Tente de novo.' }
  after(() => sincronizarSeConectado(perfil.id).catch(() => undefined))
  revalidatePath('/agenda', 'layout')
  revalidatePath('/')
  return { ok: true, href: `/agenda/${data.id}` }
}

// ------------------------------------------------------------------------------------
// Treinar o Jarvis
// ------------------------------------------------------------------------------------

const atalhoSchema = z.object({
  frase: z.string().trim().min(2, 'Escreva a frase.').max(120, 'Máximo de 120 caracteres.'),
  comando: z.string().trim().min(2, 'Escreva o comando.').max(300, 'Máximo de 300 caracteres.'),
  equipe: z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean()),
})

export type EstadoAtalho = {
  ok?: boolean
  erro?: string
  campos?: Record<string, string>
  aviso?: string
}

export async function salvarAtalho(
  id: string | null,
  _: EstadoAtalho,
  formData: FormData,
): Promise<EstadoAtalho> {
  const perfil = await obterUsuarioAtual()
  const d = atalhoSchema.safeParse(Object.fromEntries(formData))
  if (!d.success) return { erro: 'Confira os campos.', campos: errosPorCampo(d.error) }
  const intencao = interpretar(d.data.comando)
  if (intencao.tipo === 'desconhecido')
    return {
      erro: 'O Jarvis ainda não entende esse comando. Use um dos exemplos (ex.: "agenda de hoje").',
      campos: { comando: 'Comando não reconhecido.' },
    }
  const linha = {
    frase: d.data.frase,
    frase_normalizada: normalizar(d.data.frase),
    comando: d.data.comando,
    usuario_id: d.data.equipe ? null : perfil.id,
  }
  const supabase = await criarClienteServidor()
  const { error } = id
    ? await supabase.from('jarvis_atalhos').update(linha).eq('id', id)
    : await supabase.from('jarvis_atalhos').insert(linha)
  if (error?.code === '23505')
    return { erro: 'Já existe um atalho com essa frase.', campos: { frase: 'Frase repetida.' } }
  if (error) return { erro: 'Não foi possível salvar. Tente de novo.' }
  if (!id) {
    // A frase ensinada sai da lista de "não entendidas".
    await supabase
      .from('jarvis_nao_entendidas')
      .delete()
      .eq('frase_normalizada', linha.frase_normalizada)
  }
  revalidatePath('/jarvis/treinar')
  return { ok: true }
}

export async function excluirAtalho(id: string): Promise<EstadoAtalho> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Atalho inválido.' }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.from('jarvis_atalhos').delete().eq('id', id).select('id')
  if (error || !data?.length) return { erro: 'Não foi possível excluir.' }
  revalidatePath('/jarvis/treinar')
  return { ok: true }
}

export async function descartarNaoEntendida(id: string): Promise<EstadoAtalho> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Frase inválida.' }
  const supabase = await criarClienteServidor()
  await supabase.from('jarvis_nao_entendidas').delete().eq('id', id)
  revalidatePath('/jarvis/treinar')
  return { ok: true }
}

/**
 * Pergunta ao Jarvis (Módulo 15.1): primeiro os comandos por regras (sem custo); se não entender,
 * e a IA estiver ligada e abaixo do teto, a IA responde consultando o sistema com a sessão de
 * quem perguntou. Criar tarefa/compromisso volta como confirmação, nunca grava sozinho.
 */
export async function perguntarJarvis(
  frase: string,
  historico: HistoricoJarvis = [],
): Promise<Resposta> {
  const texto = String(frase ?? '').slice(0, 2000)
  const h = historicoSchema.safeParse(historico)
  const supabase = await criarClienteServidor()
  const iaPode = (await situacaoIA(supabase)).pode
  // Com a IA ligada, pergunta sobre algo específico vai direto para ela (Módulo 15.2); comando
  // curto e direto continua pelas regras, sem custo.
  const direto = iaPode && deveUsarIA(texto, interpretar(texto, hojeSP()))
  const regras = direto ? null : await executarComando(texto, { semRegistro: true })
  if (regras && regras.tipo !== 'nao_entendi') return regras

  const r = await perguntarIA(texto, h.success ? h.data : [], (f) =>
    executarComando(f, { semRegistro: true }),
  )
  if (!r.ok) {
    const base = regras ?? (await executarComando(texto, { semRegistro: true }))
    if (base.tipo !== 'nao_entendi') return base
    if (texto.trim()) await registrarNaoEntendida(texto)
    return r.motivo === 'desligada' ? base : { ...base, aviso: r.mensagem }
  }
  const p = r.proposta
  if (p?.tipo === 'tarefa')
    return {
      tipo: 'confirmar_tarefa',
      entendi: r.texto,
      dados: { titulo: p.titulo, prazo: p.prazo, hora: p.hora },
    }
  if (p?.tipo === 'compromisso')
    return {
      tipo: 'confirmar_compromisso',
      entendi: r.texto,
      dados: { titulo: p.titulo, tipo: p.tipoCompromisso, data: p.data, hora: p.hora },
    }
  if (p?.tipo === 'abrir') return { tipo: 'navegar', entendi: r.texto, href: p.href }
  if (p?.tipo === 'documento') {
    const doc = await resolverDocumento(
      supabase,
      { documento: p.documento, ramo: p.ramo, termo: p.cliente },
      hojeSP(),
    )
    return doc.tipo === 'texto' ? { ...doc, ia: true } : doc
  }
  return { tipo: 'texto', entendi: 'Resposta do Jarvis', texto: r.texto, ia: true }
}
