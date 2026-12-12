import { z } from 'zod'
import { telefoneUtilValido } from '@/lib/br/validacoes'
import { mascaraTelefoneUtil } from '@/lib/br/mascaras'
import { textoOpcional, vazioParaNull } from '@/features/cadastros/esquemas'

/**
 * Telefone útil (Módulo 31). Com seguradora: assistência 24h, sinistro, guincho... (só o admin).
 * Sem seguradora: telefone da Uniforte — 0800 ou contato com nome e função (qualquer usuário).
 */
export const telefoneUtilSchema = z.object({
  seguradora_id: z.preprocess(vazioParaNull, z.uuid().nullable()),
  nome: textoOpcional(120).refine((v) => v === null || v.length >= 2, 'Nome muito curto.'),
  descricao: z
    .string({ error: 'Informe a descrição.' })
    .trim()
    .min(2, 'Informe a descrição.')
    .max(120, 'Texto muito longo.'),
  numero: z
    .string({ error: 'Informe o telefone.' })
    .trim()
    .refine(telefoneUtilValido, 'Telefone inválido (ex.: 0800-770-9400, 4004-1234 ou com DDD).')
    .transform(mascaraTelefoneUtil),
  ordem: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().int().min(0).max(999),
  ),
})

export type TelefoneUtilEntrada = z.infer<typeof telefoneUtilSchema>

export type TelefoneUtil = {
  id: string
  seguradora_id: string | null
  nome: string | null
  descricao: string
  numero: string
  ordem: number
}

/** Link para ligar: 0800/4004 vão como estão; o telefone comum ganha o +55. */
export function linkLigar(numero: string): string {
  const d = numero.replace(/\D/g, '')
  return /^0|^[34]00\d{5}$/.test(d) ? `tel:${d}` : `tel:+55${d}`
}

/** Ordena como o usuário definiu (ordem) e, no empate, pelo nome/descrição. */
export function ordenarTelefones<T extends TelefoneUtil>(lista: T[]): T[] {
  return [...lista].sort(
    (a, b) =>
      a.ordem - b.ordem ||
      (a.nome ?? a.descricao).localeCompare(b.nome ?? b.descricao, 'pt-BR') ||
      a.numero.localeCompare(b.numero),
  )
}

/** Busca simples (Jarvis e filtros): procura no nome, na descrição e no número. */
export function filtrarTelefones<T extends TelefoneUtil & { seguradora?: string | null }>(
  lista: T[],
  termo: string,
): T[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const palavras = norm(termo)
    .split(/\s+/)
    .filter((p) => p.length >= 2)
  if (!palavras.length) return lista
  return lista.filter((t) => {
    const alvo = norm(`${t.seguradora ?? 'uniforte'} ${t.nome ?? ''} ${t.descricao} ${t.numero}`)
    return palavras.every((p) => alvo.includes(p))
  })
}
