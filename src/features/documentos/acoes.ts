'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { errosPorCampo } from '@/features/auth/esquemas'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { VALIDADE_VER, VALIDADES_LINK, type ValidadeLink } from '@/lib/storage'
import { removerArquivos, urlAssinada } from '@/lib/storage/servidor'
import { edicaoSchema, registroSchema, type DadosRegistro } from './esquemas'

type Resultado = { ok?: boolean; erro?: string }

const atualizar = (clienteId?: string) => {
  revalidatePath('/documentos')
  if (clienteId) revalidatePath(`/clientes/${clienteId}`)
}

/** Arquivo repetido? Devolve onde ele já está (só entre os clientes que o usuário pode ver). */
export async function verificarArquivo(hash: string) {
  await obterUsuarioAtual()
  if (!/^[0-9a-f]{64}$/.test(hash)) return null
  const supabase = await criarClienteServidor()
  const { data } = await supabase.rpc('documento_por_hash', { p_hash: hash }).maybeSingle()
  return data
    ? {
        documentoId: data.documento_id,
        clienteId: data.cliente_id,
        clienteNome: data.cliente_nome,
        nome: data.nome,
        naLixeira: data.na_lixeira,
      }
    : null
}

/** Próxima versão de um documento (para montar o caminho do arquivo antes do envio). */
export async function proximaVersao(documentoId: string) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(documentoId).success) return null
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('documentos')
    .select('versao_atual, cliente_id')
    .eq('id', documentoId)
    .maybeSingle()
  return data ? { versao: data.versao_atual + 1, clienteId: data.cliente_id } : null
}

/** Registra o arquivo que o navegador acabou de enviar. Se falhar, o arquivo enviado é descartado. */
export async function registrarEnvio(
  dados: DadosRegistro,
): Promise<Resultado & { versao?: number; campos?: Record<string, string> }> {
  await obterUsuarioAtual()
  const v = registroSchema.safeParse(dados)
  if (!v.success)
    return {
      erro: v.error.issues[0]?.message ?? 'Dados inválidos.',
      campos: errosPorCampo(v.error),
    }
  const d = v.data
  if (!d.caminho.replace(/^r2\//, '').startsWith(`clientes/${d.clienteId}/${d.documentoId}/`))
    return { erro: 'Caminho inválido.' }

  const supabase = await criarClienteServidor()
  const { data, error } = await supabase.rpc('registrar_documento', {
    p_documento_id: d.documentoId,
    p_cliente_id: d.clienteId,
    p_tipo_id: d.tipoId,
    p_nome: d.nome,
    p_validade: d.validade,
    p_caminho: d.caminho,
    p_nome_arquivo: d.nomeArquivo,
    p_tamanho: d.tamanho,
    p_mime: d.mime,
    p_hash: d.hash,
    p_nova_versao: d.novaVersao,
  })
  if (error) {
    // O arquivo já subiu mas não virou documento: não deixa sobra no Storage.
    const { data: usado } = await supabase
      .from('documento_versoes')
      .select('id')
      .eq('caminho', d.caminho)
      .maybeSingle()
    if (!usado) await removerArquivos([d.caminho])
    return {
      erro:
        error.code === '42501'
          ? 'Sem permissão para este cliente.'
          : 'Não foi possível registrar o documento.',
    }
  }
  if (d.apoliceId && !d.novaVersao) {
    await supabase.from('documentos').update({ apolice_id: d.apoliceId }).eq('id', d.documentoId)
    revalidatePath(`/apolices/${d.apoliceId}`)
  }
  if (d.cotacaoId && !d.novaVersao) {
    await supabase.from('documentos').update({ cotacao_id: d.cotacaoId }).eq('id', d.documentoId)
    revalidatePath('/comercial', 'layout')
  }
  if (d.sinistroId && !d.novaVersao) {
    await supabase.from('documentos').update({ sinistro_id: d.sinistroId }).eq('id', d.documentoId)
    revalidatePath(`/sinistros/${d.sinistroId}`)
  }
  if (d.operacaoId && !d.novaVersao) {
    await supabase.from('documentos').update({ operacao_id: d.operacaoId }).eq('id', d.documentoId)
    revalidatePath(`/credito/${d.operacaoId}`)
  }
  atualizar(d.clienteId)
  return { ok: true, versao: data }
}

/** URL de 10 minutos para abrir (ou baixar) uma versão. Fica registrado na auditoria. */
export async function urlDocumento(versaoId: string, baixar = false) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(versaoId).success) return { erro: 'Arquivo inválido.' }
  const supabase = await criarClienteServidor()
  const { data: v } = await supabase
    .from('documento_versoes')
    .select('caminho, nome_arquivo, documento_id')
    .eq('id', versaoId)
    .maybeSingle()
  if (!v) return { erro: 'Arquivo não encontrado ou sem permissão.' }
  const url = await urlAssinada(v.caminho, VALIDADE_VER, baixar ? v.nome_arquivo : undefined)
  if (!url) return { erro: 'Não foi possível abrir o arquivo.' }
  await supabase.rpc('registrar_acesso', {
    acao: 'abrir_documento',
    tabela: 'documentos',
    registro_id: v.documento_id,
  })
  return { url: url.url }
}

/** Link para mandar ao cliente (1 h, 24 h ou 7 dias). Fica registrado na auditoria. */
export async function gerarLinkCliente(versaoId: string, validade: ValidadeLink) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(versaoId).success || !(validade in VALIDADES_LINK))
    return { erro: 'Dados inválidos.' }
  const supabase = await criarClienteServidor()
  const { data: v } = await supabase
    .from('documento_versoes')
    .select('caminho, nome_arquivo, documento_id')
    .eq('id', versaoId)
    .maybeSingle()
  if (!v) return { erro: 'Arquivo não encontrado ou sem permissão.' }
  const url = await urlAssinada(v.caminho, VALIDADES_LINK[validade], v.nome_arquivo)
  if (!url) return { erro: 'Não foi possível gerar o link.' }
  await supabase.rpc('registrar_acesso', {
    acao: 'link_documento',
    tabela: 'documentos',
    registro_id: v.documento_id,
  })
  return { url: url.url, expiraEm: url.expiraEm.toISOString() }
}

export async function editarDocumento(
  id: string,
  clienteId: string,
  _: unknown,
  formData: FormData,
) {
  await obterUsuarioAtual()
  const v = edicaoSchema.safeParse(Object.fromEntries(formData))
  if (!v.success) return { campos: errosPorCampo(v.error) }
  const supabase = await criarClienteServidor()
  const { error } = await supabase.from('documentos').update(v.data).eq('id', id)
  if (error) return { erro: 'Não foi possível salvar.' }
  atualizar(clienteId)
  return { ok: true }
}

export async function moverParaLixeira(id: string, clienteId: string): Promise<Resultado> {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase
    .from('documentos')
    .update({ excluido_em: new Date().toISOString() }, { count: 'exact' })
    .eq('id', id)
  if (error || !count) return { erro: 'Não foi possível excluir.' }
  atualizar(clienteId)
  return { ok: true }
}

export async function restaurarDocumento(id: string, clienteId: string): Promise<Resultado> {
  await obterUsuarioAtual()
  const supabase = await criarClienteServidor()
  const { error, count } = await supabase
    .from('documentos')
    .update({ excluido_em: null }, { count: 'exact' })
    .eq('id', id)
  if (error || !count) return { erro: 'Não foi possível restaurar.' }
  atualizar(clienteId)
  return { ok: true }
}

/** Exclusão definitiva (só admin): apaga o registro e todos os arquivos das versões. */
export async function excluirDefinitivo(id: string, clienteId: string): Promise<Resultado> {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') return { erro: 'Só o administrador exclui de vez.' }
  const supabase = await criarClienteServidor()
  const { data: versoes } = await supabase
    .from('documento_versoes')
    .select('caminho')
    .eq('documento_id', id)
  const { error, count } = await supabase.from('documentos').delete({ count: 'exact' }).eq('id', id)
  if (error || !count) return { erro: 'Não foi possível excluir.' }
  await removerArquivos((versoes ?? []).map((v) => v.caminho))
  atualizar(clienteId)
  return { ok: true }
}

/** Versões de um documento (mais recente primeiro). */
export async function listarVersoes(documentoId: string) {
  await obterUsuarioAtual()
  if (!z.uuid().safeParse(documentoId).success) return []
  const supabase = await criarClienteServidor()
  const { data } = await supabase
    .from('documento_versoes')
    .select('id, versao, nome_arquivo, tamanho, mime, criado_em, perfis(nome)')
    .eq('documento_id', documentoId)
    .order('versao', { ascending: false })
  return (data ?? []).map((v) => ({
    id: v.id,
    versao: v.versao,
    nomeArquivo: v.nome_arquivo,
    tamanho: v.tamanho,
    mime: v.mime,
    criadoEm: v.criado_em,
    enviadoPor: v.perfis?.nome ?? null,
  }))
}
