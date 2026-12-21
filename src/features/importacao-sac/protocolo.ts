// Módulo 46 — Importação dos anexos do SacWeb (D185).
// A aba do SacWeb (logada pelo usuário) baixa os anexos e manda cada arquivo, por postMessage, para a
// aba receptora da Bússola, que grava no Storage com a sessão do usuário. Funções puras, para testar.
import { z } from 'zod'

export const ORIGEM_SAC = 'https://datasetparceiros.com.br'
export const LIMITE_SO_PDF = 900 * 1024 * 1024 // passando disso, só o PDF da apólice

/** "A0000001035431667288" → "1035431667288"; "517720268Q550006925" fica igual. */
export function normalizarNumeroSac(numero: string | null | undefined) {
  return (numero ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/^A(?=\d)/, '')
    .replace(/^0+/, '')
}

const semAcento = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()

const PALAVRAS_VAZIAS = new Set([
  'SEGUROS',
  'SEGURADORA',
  'S/A',
  'SA',
  'S.A',
  'S.A.',
  'CIA',
  'DE',
  'DO',
  'E',
  '-',
])

/** A seguradora da Bússola ("PORTO SEGURO") corresponde à opção do SAC ("PORTO SEGURO CIA")? */
export function seguradoraCorresponde(nomeBussola: string, opcaoSac: string) {
  const b = semAcento(nomeBussola)
    .split(/\s+/)
    .filter((p) => p && !PALAVRAS_VAZIAS.has(p))
  const s = new Set(semAcento(opcaoSac).split(/\s+/))
  return b.length > 0 && b.every((p) => s.has(p))
}

/** Arquivo que é a própria apólice (usado quando o espaço grátis aperta). */
export function ehPdfDaApolice(nomeArquivo: string, tipoSac = '') {
  const n = semAcento(nomeArquivo).replace(/APOLICESAC/g, '')
  if (!/\.PDF$/.test(n) || /BOLETO|PROPOSTA/.test(n)) return false
  return /APOLICE|PDFCIA/.test(n) || /^APOLICE/.test(semAcento(tipoSac))
}

/** Tipo de documento sugerido pelo nome do arquivo. */
export function tipoPeloNome(
  nomeArquivo: string,
  tipos: { id: string; nome: string }[],
  tipoSac = '',
) {
  const n = `${semAcento(tipoSac)} ${semAcento(nomeArquivo).replace(/APOLICESAC/g, '')}`
  const achar = (re: RegExp) => tipos.find((t) => re.test(semAcento(t.nome)))?.id
  const regras: [RegExp, RegExp][] = [
    [/BOLETO/, /BOLETO/],
    [/PROPOSTA/, /PROPOSTA/],
    [/ENDOSSO/, /ENDOSSO/],
    [/APOLICE/, /APOLICE/],
    [/CNH/, /CNH/],
    [/CRLV|DOCUMENTO DO VEICULO/, /CRLV|VEICULO/],
  ]
  for (const [arquivo, tipo] of regras)
    if (arquivo.test(n)) {
      const id = achar(tipo)
      if (id) return id
    }
  return achar(/^OUTRO/) ?? tipos[0]?.id
}

export const mensagemArquivoSchema = z.object({
  tipo: z.literal('arquivo'),
  id: z.string().min(1).max(100),
  apoliceId: z.uuid(),
  codigoSac: z.string().max(40).optional(),
  tipoSac: z.string().max(80).optional(),
  nomeArquivo: z.string().min(1).max(255),
  arquivo: z.instanceof(Blob),
})
export type MensagemArquivo = z.infer<typeof mensagemArquivoSchema>
