import { describe, expect, it } from 'vitest'
import {
  arquivoAceito,
  caminhoDocumento,
  extensao,
  podeVisualizar,
  tamanhoLegivel,
  tipoMime,
} from '@/lib/storage'
import { nomeSugerido, registroSchema, situacaoValidade } from './esquemas'

const cli = '10000000-0000-4000-8000-000000000001'
const doc = '20000000-0000-4000-8000-000000000002'

describe('armazenamento', () => {
  it('monta o caminho clientes/<cliente>/<documento>/v<versão>.<ext>', () => {
    expect(caminhoDocumento(cli, doc, 3, 'Apólice Porto.PDF')).toBe(`clientes/${cli}/${doc}/v3.pdf`)
  })

  it('reconhece o tipo pela extensão quando o navegador não informa (HEIC)', () => {
    expect(tipoMime('foto.HEIC', '')).toBe('image/heic')
    expect(tipoMime('planilha.xlsx', 'application/octet-stream')).toContain('spreadsheetml')
    expect(extensao('sem-extensao')).toBe('')
  })

  it('aceita só os formatos combinados', () => {
    expect(arquivoAceito('apolice.pdf', 'application/pdf')).toBe(true)
    expect(arquivoAceito('virus.exe', 'application/x-msdownload')).toBe(false)
    expect(arquivoAceito('video.mp4', 'video/mp4')).toBe(false)
  })

  it('abre no sistema só PDF e imagem comum', () => {
    expect(podeVisualizar('application/pdf')).toBe(true)
    expect(podeVisualizar('image/jpeg')).toBe(true)
    expect(podeVisualizar('image/heic')).toBe(false)
    expect(
      podeVisualizar('application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    ).toBe(false)
  })

  it('mostra tamanhos legíveis', () => {
    expect(tamanhoLegivel(512)).toBe('512 B')
    expect(tamanhoLegivel(2048)).toBe('2 KB')
    expect(tamanhoLegivel(1.5 * 1024 * 1024)).toBe('1,5 MB')
  })
})

describe('documentos', () => {
  const base = {
    documentoId: doc,
    clienteId: cli,
    tipoId: '30000000-0000-4000-8000-000000000003',
    nome: 'CNH João',
    validade: '10/05/2027',
    caminho: `clientes/${cli}/${doc}/v1.pdf`,
    nomeArquivo: 'cnh.pdf',
    tamanho: 1000,
    mime: 'application/pdf',
    hash: 'a'.repeat(64),
    novaVersao: false,
  }

  it('aceita o registro e converte a validade', () => {
    const r = registroSchema.parse(base)
    expect(r.validade).toBe('2027-05-10')
  })

  it('recusa caminho fora do padrão, arquivo grande e hash inválido', () => {
    expect(registroSchema.safeParse({ ...base, caminho: '../outro/arquivo.pdf' }).success).toBe(
      false,
    )
    expect(registroSchema.safeParse({ ...base, tamanho: 21 * 1024 * 1024 }).success).toBe(false)
    expect(registroSchema.safeParse({ ...base, hash: 'xyz' }).success).toBe(false)
  })

  it('sugere o nome a partir do arquivo', () => {
    expect(nomeSugerido('Apolice_Porto__2026.pdf')).toBe('Apolice Porto 2026')
  })

  it('classifica a validade: vencido, vencendo (30 dias) ou válido', () => {
    expect(situacaoValidade('2026-12-01', '2026-12-03')).toBe('vencido')
    expect(situacaoValidade('2026-12-20', '2026-12-03')).toBe('vencendo')
    expect(situacaoValidade('2027-06-01', '2026-12-03')).toBe('valido')
    expect(situacaoValidade(null)).toBeNull()
  })
})
