'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { idUniforte } from '@/features/apolices/carregar'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import type { ContextoImportacao, TipoDePara } from './conferir'
import { blocoSchema, encerrarSchema, iniciarSchema, pedidoContextoSchema } from './esquemas'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

/** Consultas com "in" em partes, para não estourar o tamanho da URL. */
async function emPartes<T>(
  lista: string[],
  buscar: (parte: string[]) => PromiseLike<{ data: T[] | null }>,
) {
  const unicos = [...new Set(lista.filter(Boolean))]
  const saida: T[] = []
  for (let i = 0; i < unicos.length; i += 150) {
    const { data } = await buscar(unicos.slice(i, i + 150))
    if (data) saida.push(...data)
  }
  return saida
}

export type RespostaContexto =
  { ok: true; contexto: ContextoImportacao } | { ok: false; erro: string }

/** Cadastros e registros já existentes que a conferência precisa (só o que bate com a planilha). */
export async function carregarContexto(pedido: unknown): Promise<RespostaContexto> {
  await obterUsuarioAtual()
  const p = pedidoContextoSchema.safeParse(pedido)
  if (!p.success)
    return { ok: false, erro: 'Planilha com dados inválidos ou grande demais (máx. 5.000 linhas).' }
  const supabase: Cliente = await criarClienteServidor()
  const { documentos, emails, numeros } = p.data

  const [seguradoras, ramos, corretores, instituicoes, produtos, dePara, parceiroId] =
    await Promise.all([
      supabase.from('seguradoras').select('id, nome').order('nome'),
      supabase.from('ramos').select('id, nome').eq('ativo', true).order('nome'),
      supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
      supabase.from('instituicoes_financeiras').select('id, nome').order('nome'),
      supabase.from('produtos_financeiros').select('id, instituicao_id, nome'),
      supabase.from('importacao_de_para').select('tipo, origem, acao, destino_id'),
      idUniforte(supabase),
    ])
  if (seguradoras.error || ramos.error || corretores.error || dePara.error) {
    return { ok: false, erro: 'Não foi possível carregar os cadastros. Tente de novo.' }
  }

  const [apolices, contratos, clientes, emailsUsados] = await Promise.all([
    emPartes(numeros, (parte) =>
      supabase.from('apolices').select('seguradora_id, numero_apolice').in('numero_apolice', parte),
    ),
    emPartes(numeros, (parte) =>
      supabase.from('operacoes_financeiras').select('numero_contrato').in('numero_contrato', parte),
    ),
    emPartes(documentos, (parte) =>
      supabase.from('clientes').select('documento, email').in('documento', parte),
    ),
    emPartes(emails, (parte) =>
      supabase.from('clientes').select('email, documento').in('email', parte),
    ),
  ])

  return {
    ok: true,
    contexto: {
      seguradoras: seguradoras.data ?? [],
      ramos: ramos.data ?? [],
      corretores: (corretores.data ?? []).map((c) => ({ id: c.id, nome: c.nome ?? '' })),
      instituicoes: instituicoes.data ?? [],
      produtos: produtos.data ?? [],
      parceiroId,
      dePara: (dePara.data ?? []).map((d) => ({
        tipo: d.tipo as TipoDePara,
        origem: d.origem,
        acao: d.acao as 'mapear' | 'parceiro',
        destino_id: d.destino_id,
      })),
      apolices: apolices
        .filter((a) => a.numero_apolice)
        .map((a) => `${a.seguradora_id}|${a.numero_apolice!.toUpperCase()}`),
      contratos: contratos
        .filter((c) => c.numero_contrato)
        .map((c) => c.numero_contrato!.toUpperCase()),
      clientes: clientes
        .filter((c) => c.documento)
        .map((c) => ({ documento: c.documento!, email: c.email })),
      emails: emailsUsados
        .filter((e) => e.email)
        .map((e) => ({ email: e.email!.toLowerCase(), documento: e.documento })),
    },
  }
}

/** Salva o de-para escolhido na tela e abre o lote. */
export async function iniciarImportacao(
  dados: unknown,
): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  const perfil = await obterUsuarioAtual()
  const p = iniciarSchema.safeParse(dados)
  if (!p.success) return { ok: false, erro: 'Dados da importação inválidos.' }
  const supabase = await criarClienteServidor()
  if (p.data.dePara.length) {
    const { error } = await supabase.from('importacao_de_para').upsert(
      p.data.dePara.map((d) => ({ ...d, destino_id: d.acao === 'mapear' ? d.destino_id : null })),
      { onConflict: 'tipo,origem' },
    )
    if (error) return { ok: false, erro: 'Não foi possível salvar as correspondências de nomes.' }
  }
  const { data, error } = await supabase
    .from('importacoes')
    .insert({ arquivo: p.data.arquivo, opcoes: p.data.opcoes, usuario_id: perfil.id })
    .select('id')
    .single()
  if (error || !data) return { ok: false, erro: 'Não foi possível abrir a importação.' }
  return { ok: true, id: data.id }
}

export type ResultadoBloco = {
  linha: number
  situacao: 'importada' | 'pulada'
  motivo: string | null
  cliente: 'novo' | 'existente'
}

/** Grava um bloco de linhas (tudo ou nada dentro do bloco). */
export async function importarBloco(
  dados: unknown,
): Promise<{ ok: true; resultados: ResultadoBloco[] } | { ok: false; erro: string }> {
  await obterUsuarioAtual()
  const p = blocoSchema.safeParse(dados)
  if (!p.success) {
    const linha = (dados as { itens?: { linha?: number }[] })?.itens?.[
      Number(p.error.issues[0]?.path[1])
    ]?.linha
    return {
      ok: false,
      erro: `Dados inválidos${linha ? ` na linha ${linha}` : ''}: ${p.error.issues[0]?.message ?? ''}`,
    }
  }
  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('importar_itens', {
    p_importacao: p.data.importacaoId,
    p_itens: p.data.itens,
    p_opcoes: p.data.opcoes,
  })
  if (error) return { ok: false, erro: error.message.slice(0, 500) }
  return { ok: true, resultados: (data ?? []) as ResultadoBloco[] }
}

/** Fecha o lote. Se algo falhou no meio, desfaz o que já tinha entrado (tudo ou nada). */
export async function encerrarImportacao(dados: unknown): Promise<{ ok: boolean; erro?: string }> {
  await obterUsuarioAtual()
  const p = encerrarSchema.safeParse(dados)
  if (!p.success) return { ok: false, erro: 'Dados inválidos.' }
  const supabase = await criarClienteServidor()
  const { importacaoId, ok, erro, totais, relatorio } = p.data
  if (ok) {
    const { error } = await supabase
      .from('importacoes')
      .update({ situacao: 'concluida', concluida_em: new Date().toISOString(), totais, relatorio })
      .eq('id', importacaoId)
    if (error)
      return { ok: false, erro: 'Importação gravada, mas não foi possível fechar o relatório.' }
  } else {
    await supabase.from('importacoes').update({ erro, totais, relatorio }).eq('id', importacaoId)
    const { error } = await supabase.rpc('desfazer_importacao_planilha', { p_id: importacaoId })
    if (error)
      return {
        ok: false,
        erro: `Falhou e não consegui desfazer o que já tinha entrado: ${error.message}`,
      }
  }
  revalidatePath('/configuracoes/importacao')
  revalidatePath('/clientes')
  revalidatePath('/apolices')
  return { ok: true }
}

export async function desfazerImportacao(id: string): Promise<{ ok?: boolean; erro?: string }> {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(id).success) return { erro: 'Importação inválida.' }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.rpc('desfazer_importacao_planilha', { p_id: id })
  if (error) {
    return {
      erro:
        error.code === '42501' || error.code === '23514'
          ? error.message
          : 'Não foi possível desfazer.',
    }
  }
  revalidatePath('/configuracoes/importacao')
  revalidatePath('/clientes')
  revalidatePath('/apolices')
  revalidatePath('/credito')
  return { ok: true }
}
