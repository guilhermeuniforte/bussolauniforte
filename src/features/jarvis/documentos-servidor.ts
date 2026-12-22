import 'server-only'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { formatarData } from '@/lib/formatadores'
import {
  apolicesAtuais,
  comandoEscolha,
  nivelNome,
  NOME_TIPO,
  padraoSemAcento,
  RAMOS,
  ramoCorresponde,
  ROTULO_TIPO,
  type PedidoDocumento,
} from './documentos'

// Jarvis envia documentos da apólice (Módulo 48). Tudo com a sessão de quem pediu (RLS); o
// arquivo só é aberto pela tela (urlDocumento), que registra o acesso na auditoria.

type Supabase = Awaited<ReturnType<typeof criarClienteServidor>>

export type ArquivoJarvis = {
  versaoId: string
  nome: string
  detalhe: string
  href: string
}

export type OpcaoJarvis = { titulo: string; detalhe?: string; comando: string }

export type RespostaDocumento =
  | { tipo: 'arquivos'; entendi: string; texto?: string; arquivos: ArquivoJarvis[] }
  | { tipo: 'escolher'; entendi: string; texto: string; opcoes: OpcaoJarvis[] }
  | {
      tipo: 'texto'
      entendi: string
      texto: string
      itens?: { titulo: string; detalhe?: string; href?: string }[]
    }

type ClienteAchado = { id: string; nome: string; nome_fantasia: string | null; nivel: number }

type ApoliceLinha = {
  id: string
  cliente_id: string
  numero_apolice: string | null
  numero_proposta: string | null
  apolice_anterior_id: string | null
  inicio_vigencia: string | null
  fim_vigencia: string | null
  ramos: { nome: string } | null
  seguradoras: { nome: string } | null
  itens_apolice: { descricao: string | null; ativo: boolean }[] | null
}

type DocumentoLinha = {
  id: string
  apolice_id: string
  nome: string
  criado_em: string
  documento_versoes: { id: string; versao: number; nome_arquivo: string; criado_em: string }[]
}

const MAX_ARQUIVOS = 12

const rotuloRamo = (chave: string | null) => (chave ? (RAMOS[chave]?.rotulo ?? chave) : null)

function entendiPedido(p: PedidoDocumento, cliente?: string) {
  const r = ROTULO_TIPO[p.documento]
  const ramo = rotuloRamo(p.ramo)
  const quem = cliente ?? (p.termo ? `“${p.termo}”` : '')
  return `Enviar ${r.artigo} ${r.um}${ramo ? ` do ${ramo}` : ''}${quem ? ` de ${quem}` : ''}`
}

function vigencia(a: Pick<ApoliceLinha, 'inicio_vigencia' | 'fim_vigencia'>) {
  if (!a.inicio_vigencia && !a.fim_vigencia) return ''
  return `${a.inicio_vigencia ? formatarData(a.inicio_vigencia) : '?'} a ${a.fim_vigencia ? formatarData(a.fim_vigencia) : '?'}`
}

function numeroDe(a: ApoliceLinha) {
  return a.numero_apolice
    ? `nº ${a.numero_apolice}`
    : a.numero_proposta
      ? `proposta ${a.numero_proposta}`
      : 'aguardando emissão'
}

function itensDe(a: ApoliceLinha) {
  const itens = (a.itens_apolice ?? [])
    .filter((i) => i.ativo && i.descricao)
    .map((i) => i.descricao!)
  if (!itens.length) return ''
  return itens.length > 2
    ? `${itens.slice(0, 2).join(', ')} e mais ${itens.length - 2}`
    : itens.join(', ')
}

/** Clientes cujo nome corresponde ao termo (sem acento, por partes do nome). */
async function acharClientes(supabase: Supabase, termo: string): Promise<ClienteAchado[]> {
  const padrao = padraoSemAcento(termo)
  if (!padrao) return []
  const { data } = await supabase
    .from('clientes')
    .select('id, nome, nome_fantasia')
    .or(`nome.ilike.%${padrao}%,nome_fantasia.ilike.%${padrao}%`)
    .limit(300)
  const achados = (data ?? [])
    .map((c) => ({ ...c, nivel: nivelNome(termo, c.nome, c.nome_fantasia) }))
    .filter((c) => c.nivel > 0)
  const melhor = Math.max(0, ...achados.map((c) => c.nivel))
  return achados.filter((c) => c.nivel === melhor).sort((a, b) => a.nome.localeCompare(b.nome))
}

async function apolicesDosClientes(supabase: Supabase, clientes: string[]) {
  if (!clientes.length) return []
  const { data } = await supabase
    .from('apolices')
    .select(
      'id, cliente_id, numero_apolice, numero_proposta, apolice_anterior_id, inicio_vigencia, fim_vigencia, ramos(nome), seguradoras(nome), itens_apolice(descricao, ativo)',
    )
    .in('cliente_id', clientes.slice(0, 50))
    .is('cancelada_em', null)
    .order('inicio_vigencia', { ascending: false })
    .limit(500)
  return (data ?? []) as unknown as ApoliceLinha[]
}

/** Documentos do tipo pedido nas apólices, com as versões. */
async function documentosDoTipo(supabase: Supabase, apolices: string[], tipo: string) {
  if (!apolices.length) return []
  const { data: t } = await supabase
    .from('tipos_documento')
    .select('id')
    .ilike('nome', tipo)
    .maybeSingle()
  if (!t) return []
  const { data } = await supabase
    .from('documentos')
    .select(
      'id, apolice_id, nome, criado_em, documento_versoes(id, versao, nome_arquivo, criado_em)',
    )
    .in('apolice_id', apolices.slice(0, 200))
    .eq('tipo_id', t.id)
    .is('excluido_em', null)
    .order('criado_em', { ascending: false })
    .limit(500)
  return (data ?? []) as unknown as DocumentoLinha[]
}

const ultimaVersao = (d: DocumentoLinha) =>
  [...(d.documento_versoes ?? [])].sort((a, b) => b.versao - a.versao)[0]

/** Resolve o pedido: acha cliente, apólice atual e o arquivo; pergunta quando houver dúvida. */
export async function resolverDocumento(
  supabase: Supabase,
  pedido: PedidoDocumento,
  hoje: string,
): Promise<RespostaDocumento> {
  const tipoNome = NOME_TIPO[pedido.documento]
  const r = ROTULO_TIPO[pedido.documento]

  // 1. Apólice já escolhida.
  if (pedido.apoliceId) {
    const { data } = await supabase
      .from('apolices')
      .select(
        'id, cliente_id, numero_apolice, numero_proposta, apolice_anterior_id, inicio_vigencia, fim_vigencia, ramos(nome), seguradoras(nome), itens_apolice(descricao, ativo), clientes(nome)',
      )
      .eq('id', pedido.apoliceId)
      .maybeSingle()
    if (!data)
      return { tipo: 'texto', entendi: entendiPedido(pedido), texto: 'Não encontrei essa apólice.' }
    const ap = data as unknown as ApoliceLinha & { clientes: { nome: string } | null }
    return entregar(supabase, pedido, ap, ap.clientes?.nome ?? '')
  }

  // 2. Cliente: escolhido no botão ou pelo nome.
  let clientes: ClienteAchado[]
  let termoUsado = pedido.termo
  let ramo = pedido.ramo
  if (pedido.clienteId) {
    const { data } = await supabase
      .from('clientes')
      .select('id, nome, nome_fantasia')
      .eq('id', pedido.clienteId)
      .maybeSingle()
    clientes = data ? [{ ...data, nivel: 2 }] : []
  } else {
    clientes = await acharClientes(supabase, pedido.termo)
    // A palavra do ramo pode ser parte do nome ("Loja Silva", "Casa do Pão"): segunda tentativa.
    if (!clientes.length && pedido.palavraRamo) {
      termoUsado = `${pedido.palavraRamo} ${pedido.termo}`
      clientes = await acharClientes(supabase, termoUsado)
      if (clientes.length) ramo = null
    }
  }
  const pedidoAtual: PedidoDocumento = { ...pedido, ramo, termo: termoUsado }
  if (!clientes.length)
    return {
      tipo: 'texto',
      entendi: entendiPedido(pedidoAtual),
      texto: `Não encontrei cliente com o nome “${pedido.termo}”. Confira o nome ou tente só o primeiro e o último nome.`,
    }

  const apolices = await apolicesDosClientes(
    supabase,
    clientes.map((c) => c.id),
  )
  const doRamo = apolices.filter((a) => ramoCorresponde(ramo, a.ramos?.nome ?? ''))

  // Vários clientes: fica só com quem tem apólice do ramo; se ainda sobrar mais de um, pergunta.
  let candidatos = clientes
  if (clientes.length > 1) {
    const comApolice = clientes.filter((c) => doRamo.some((a) => a.cliente_id === c.id))
    if (comApolice.length) candidatos = comApolice
  }
  if (candidatos.length > 1) {
    const visiveis = candidatos.slice(0, 10)
    return {
      tipo: 'escolher',
      entendi: entendiPedido(pedidoAtual),
      texto: `Encontrei ${candidatos.length} clientes com esse nome. De qual deles?`,
      opcoes: visiveis.map((c) => {
        const qtd = doRamo.filter((a) => a.cliente_id === c.id).length
        return {
          titulo: c.nome,
          detalhe: [
            c.nome_fantasia && c.nome_fantasia !== c.nome ? c.nome_fantasia : '',
            qtd
              ? `${qtd} ${qtd === 1 ? 'apólice' : 'apólices'}${ramo ? ` de ${rotuloRamo(ramo)}` : ''}`
              : '',
          ]
            .filter(Boolean)
            .join(' · '),
          comando: comandoEscolha({ documento: pedido.documento, ramo, clienteId: c.id }),
        }
      }),
    }
  }

  const cliente = candidatos[0]!
  const lista = doRamo.filter((a) => a.cliente_id === cliente.id)
  if (!lista.length) {
    const outras = apolices.filter((a) => a.cliente_id === cliente.id)
    return {
      tipo: 'texto',
      entendi: entendiPedido(pedidoAtual, cliente.nome),
      texto: ramo
        ? `${cliente.nome} não tem apólice de ${rotuloRamo(ramo)} no sistema.${outras.length ? ' Apólices cadastradas:' : ''}`
        : `${cliente.nome} não tem apólices no sistema.`,
      itens: ramo
        ? outras.slice(0, 8).map((a) => ({
            titulo: `${a.ramos?.nome ?? 'Apólice'} · ${a.seguradoras?.nome ?? ''}`,
            detalhe: [numeroDe(a), vigencia(a)].filter(Boolean).join(' · '),
            href: `/apolices/${a.id}`,
          }))
        : undefined,
    }
  }

  // 3. Apólice atual (vigente); se sobrar mais de uma, pergunta.
  const docs = await documentosDoTipo(
    supabase,
    lista.map((a) => a.id),
    tipoNome,
  )
  const comArquivo = new Set(docs.filter((d) => ultimaVersao(d)).map((d) => d.apolice_id))
  const atuais = apolicesAtuais(
    lista.map((a) => ({ ...a, temArquivo: comArquivo.has(a.id) })),
    hoje,
  )
  if (atuais.length > 1)
    return {
      tipo: 'escolher',
      entendi: entendiPedido(pedidoAtual, cliente.nome),
      texto: `${cliente.nome} tem ${atuais.length} apólices${ramo ? ` de ${rotuloRamo(ramo)}` : ''} vigentes. Qual delas?`,
      opcoes: atuais.slice(0, 10).map((a) => ({
        titulo: `${a.ramos?.nome ?? 'Apólice'} · ${a.seguradoras?.nome ?? ''} · ${numeroDe(a)}`,
        detalhe: [vigencia(a), itensDe(a)].filter(Boolean).join(' · '),
        comando: comandoEscolha({ documento: pedido.documento, apoliceId: a.id }),
      })),
    }

  return entregar(supabase, pedidoAtual, atuais[0]!, cliente.nome, docs)

  async function entregar(
    s: Supabase,
    p: PedidoDocumento,
    ap: ApoliceLinha,
    nomeCliente: string,
    jaLidos?: DocumentoLinha[],
    jaTentouAnterior = false,
  ): Promise<RespostaDocumento> {
    const daApolice = (jaLidos ?? (await documentosDoTipo(s, [ap.id], tipoNome))).filter(
      (d) => d.apolice_id === ap.id,
    )
    const descricao = [ap.ramos?.nome, ap.seguradoras?.nome, numeroDe(ap)]
      .filter(Boolean)
      .join(' · ')
    const entendi = `${r.um[0]!.toUpperCase()}${r.um.slice(1)} de ${nomeCliente}`
    const arquivos: ArquivoJarvis[] = []
    // Apólice e proposta: só o arquivo mais novo. Boleto e endosso: todos (até 12), do mais novo.
    const usar =
      p.documento === 'apolice' || p.documento === 'proposta' ? daApolice.slice(0, 1) : daApolice
    for (const d of usar.slice(0, MAX_ARQUIVOS)) {
      const v = ultimaVersao(d)
      if (v)
        arquivos.push({
          versaoId: v.id,
          nome: v.nome_arquivo,
          detalhe: d.nome !== v.nome_arquivo ? d.nome : formatarData(v.criado_em.slice(0, 10)),
          href: `/apolices/${ap.id}`,
        })
    }
    if (!arquivos.length && ap.apolice_anterior_id && !jaTentouAnterior) {
      // Renovação ainda sem arquivo (aguardando emissão): oferece o da apólice anterior.
      const { data: anterior } = await s
        .from('apolices')
        .select(
          'id, cliente_id, numero_apolice, numero_proposta, apolice_anterior_id, inicio_vigencia, fim_vigencia, ramos(nome), seguradoras(nome), itens_apolice(descricao, ativo)',
        )
        .eq('id', ap.apolice_anterior_id)
        .maybeSingle()
      if (anterior) {
        const r2 = await entregar(
          s,
          p,
          anterior as unknown as ApoliceLinha,
          nomeCliente,
          undefined,
          true,
        )
        if (r2.tipo === 'arquivos')
          return {
            ...r2,
            texto: `A apólice atual (${descricao}, ${vigencia(ap)}) ainda não tem ${r.um} anexad${r.artigo}. Segue ${r.artigo} ${r.um} da apólice anterior: ${r2.texto ?? ''}`,
          }
      }
    }
    if (!arquivos.length)
      return {
        tipo: 'texto',
        entendi,
        texto: `A apólice ${descricao} (${vigencia(ap)}) não tem ${r.artigo === 'a' ? 'nenhuma' : 'nenhum'} ${r.um} anexad${r.artigo} no sistema.`,
        itens: [{ titulo: 'Abrir a apólice', detalhe: descricao, href: `/apolices/${ap.id}` }],
      }
    // Apólice e proposta mostram só o arquivo mais novo; o aviso é só para boletos e endossos.
    const extra =
      usar.length > arquivos.length ? ` Mostrando os ${arquivos.length} mais recentes.` : ''
    return {
      tipo: 'arquivos',
      entendi,
      texto: `${descricao}${vigencia(ap) ? ` · vigência ${vigencia(ap)}` : ''}${itensDe(ap) ? ` · ${itensDe(ap)}` : ''}.${extra}`,
      arquivos,
    }
  }
}
