// Leitura da planilha exportada do sistema da Uniforte (uma linha por apólice).
// Função pura: recebe as linhas já lidas do .xlsx (matriz de células) e devolve dados normalizados.
// A leitura do arquivo acontece no navegador; o arquivo não sobe para o servidor.

import { placaValida, soAlfanumerico, soDigitos } from '@/lib/br/validacoes'

export type Celula = string | number | boolean | Date | null | undefined

/** `percentual` null: a planilha não traz a divisão (a conferência divide igual). */
export type CorretorPlanilha = { nome: string; percentual: number | null }

export type LinhaPlanilha = {
  /** Número da linha no Excel (o cabeçalho é a linha 1). */
  linha: number
  cliente: {
    tipo: 'pf' | 'pj'
    nome: string
    documento: string | null
    data_nascimento: string | null
    profissao: string | null
    email: string | null
    telefone: string | null
    cep: string | null
    logradouro: string | null
    numero: string | null
    complemento: string | null
    bairro: string | null
    cidade: string | null
    uf: string | null
    observacoes: string | null
  }
  produto: string | null
  numero: string
  classe: string
  seguradora: string
  inicio: string | null
  fim: string | null
  percentualComissao: number
  percentualIof: number
  iof: number
  premioLiquido: number
  comissaoPlanilha: number
  corretores: CorretorPlanilha[]
  formaPagamento: 'boleto' | 'debito' | 'cartao' | 'carne' | 'pix' | 'outro'
  parcelas: number
  status: string
  veiculo: { descricao: string; placa: string | null } | null
  consorcio: boolean
}

export type ResultadoLeitura =
  { ok: true; linhas: LinhaPlanilha[]; ignoradas: number } | { ok: false; erro: string }

/**
 * Colunas sem as quais a planilha não é a exportação da Uniforte. Há dois relatórios: o de produção
 * (com Classe, prêmios, Status e % de cada corretor) e o de apólices vigentes (com Ramo, sem valores).
 */
const OBRIGATORIAS = ['CLIENTE', 'CPFCNPJ', 'NAPOLICE', 'CLASSE', 'SEGURADORA', 'INICIO', 'TERMINO']
/** Nomes alternativos de coluna (relatório de apólices vigentes). */
const SINONIMOS: Record<string, string> = { RAMO: 'CLASSE' }

/** Ramos de transporte com fatura mensal: entram como apólice aberta (averbações). */
const RAMOS_AVERBAVEIS =
  /RCTR|RCF-?DC|RC-?DC|DESVIO DE CARGA|RC-?V\b|VEICULO TRANSPORTADOR|TRANSPORTE|RCTA|RCT AEREO|RCTF|RCTR-VI|RCA-C/

export function ramoAverbavel(classe: string) {
  return RAMOS_AVERBAVEIS.test(normalizarNome(classe))
}

/** "Nº Apólice" → "NAPOLICE": maiúsculas, sem acento, só letras, números e "_". */
export function chaveColuna(nome: string): string {
  return normalizarNome(nome)
    .replace(/º/g, '')
    .replace(/[^A-Z0-9_]/g, '')
}

/** Maiúsculas, sem acento e com espaços simples (para comparar nomes). */
export function normalizarNome(valor: string): string {
  return valor.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
}

export function texto(v: Celula): string | null {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return null
  const t = String(v).replace(/\s+/g, ' ').trim()
  return t === '' ? null : t
}

/** 12,5 / "0,57" / "1.234,56" / "1234.56" → número (vazio = 0). */
export function numero(v: Celula): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const t = texto(v)
  if (!t) return 0
  const limpo = t.replace(/[R$%\s]/g, '')
  const normal = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const n = Number(normal)
  return Number.isFinite(n) ? n : 0
}

/** Date do Excel ou "dd/mm/aaaa" → "aaaa-mm-dd". */
export function data(v: Celula): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // O leitor entrega a data à meia-noite UTC: usar os campos UTC evita voltar um dia.
    return v.toISOString().slice(0, 10)
  }
  const t = texto(v)
  const m = t?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  if (t && /^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10)
  return null
}

const PAGAMENTO: [RegExp, LinhaPlanilha['formaPagamento']][] = [
  [/CARTAO|CREDITO/, 'cartao'],
  [/DEBITO/, 'debito'],
  [/BOLETO|FICHA/, 'boleto'],
  [/CARNE/, 'carne'],
  [/PIX/, 'pix'],
]

export function formaPagamento(v: Celula): LinhaPlanilha['formaPagamento'] {
  const t = normalizarNome(texto(v) ?? '')
  return PAGAMENTO.find(([re]) => re.test(t))?.[1] ?? 'outro'
}

/** "TOYOTA HILUX ... (TLU-8G68)" → descrição + placa. */
export function veiculoDoDetalhe(detalhe: string | null): LinhaPlanilha['veiculo'] {
  if (!detalhe) return null
  const m = detalhe.match(/\(([A-Z]{3})-?(\d[A-Z0-9]\d{2})\)\s*$/i)
  const placa = m ? `${m[1]}${m[2]}`.toUpperCase() : null
  const descricao = detalhe.replace(/\s*\([A-Z]{3}-?\d[A-Z0-9]\d{2}\)\s*$/i, '').slice(0, 200)
  if (descricao.trim().length < 2) return null
  return { descricao, placa: placa && placaValida(placa) ? placa : null }
}

function documento(v: Celula, tipoPessoa: string | null): string | null {
  let doc = soAlfanumerico(typeof v === 'number' ? String(Math.trunc(v)) : (texto(v) ?? ''))
  if (!doc) return null
  // Planilha com o CPF/CNPJ como número perde os zeros à esquerda.
  const juridica = /JURIDICA/.test(normalizarNome(tipoPessoa ?? ''))
  if (/^\d+$/.test(doc)) {
    if (juridica || doc.length > 11) doc = doc.padStart(14, '0')
    else doc = doc.padStart(11, '0')
  }
  return doc.length === 11 || doc.length === 14 ? doc : null
}

/**
 * O relatório da Uniforte exporta o número com "A" e zeros à esquerda até 20 caracteres
 * (A0000000005500038425). Fica só o número da seguradora (5500038425).
 */
export function numeroApolice(n: string): string {
  const t = n.trim()
  if (t.length === 20 && /^A[0-9]/.test(t)) return t.replace(/^A0*/, '') || t
  return t
}

export function lerPlanilhaUniforte(matriz: Celula[][]): ResultadoLeitura {
  const inicio = matriz.findIndex((l) => l.some((c) => chaveColuna(String(c ?? '')) === 'NAPOLICE'))
  if (inicio < 0) {
    return {
      ok: false,
      erro: 'Não achei a coluna "NºApólice". Use a planilha exportada do sistema da Uniforte.',
    }
  }
  const indice = new Map<string, number>()
  matriz[inicio].forEach((c, i) => {
    const k = chaveColuna(String(c ?? ''))
    if (k && !indice.has(k)) indice.set(k, i)
  })
  for (const [alt, chave] of Object.entries(SINONIMOS)) {
    if (!indice.has(chave) && indice.has(alt)) indice.set(chave, indice.get(alt)!)
  }
  // Relatório de apólices vigentes: sem coluna de status (todas valem) e sem % dos corretores.
  const temStatus = indice.has('STATUS')
  const faltam = OBRIGATORIAS.filter((k) => !indice.has(k))
  if (faltam.length) return { ok: false, erro: `Faltam colunas na planilha: ${faltam.join(', ')}.` }

  const linhas: LinhaPlanilha[] = []
  let ignoradas = 0
  matriz.slice(inicio + 1).forEach((r, i) => {
    const g = (k: string): Celula => {
      const idx = indice.get(k)
      return idx === undefined ? null : r[idx]
    }
    const nome = texto(g('CLIENTE'))
    const num = texto(g('NAPOLICE'))
    if (!nome || !num || nome.length < 2) {
      ignoradas++ // linha em branco ou de totais
      return
    }

    const tipoPessoa = texto(g('TIPOPESSOA'))
    const doc = documento(g('CPFCNPJ'), tipoPessoa)
    const fones = ['FONE1', 'FONE2', 'FONE3', 'FONE4']
      .map((k) => soDigitos(texto(g(k)) ?? ''))
      .filter((f) => f.length >= 8)
    const unicos = [...new Set(fones)]
    const email = texto(g('EMAIL'))?.toLowerCase() ?? null
    const email2 = texto(g('EMAIL2'))?.toLowerCase() ?? null
    const obs = [
      unicos.length > 1 ? `Outros telefones: ${unicos.slice(1).join(', ')}` : null,
      email2 && email2 !== email ? `E-mail 2: ${email2}` : null,
    ].filter(Boolean)

    const corretores: CorretorPlanilha[] = []
    for (const n of ['1', '2', '3', '4']) {
      const c = texto(g(`CORRETOR${n}`))
      if (!c) continue
      if (!indice.has(`CORRETOR${n}_1`)) {
        if (!corretores.some((x) => normalizarNome(x.nome) === normalizarNome(c))) {
          corretores.push({ nome: c, percentual: null })
        }
        continue
      }
      const p = numero(g(`CORRETOR${n}_1`))
      if (p > 0) corretores.push({ nome: c, percentual: p })
    }
    const classe = normalizarNome(texto(g('CLASSE')) ?? '')
    const cep = soDigitos(texto(g('CEP')) ?? '')

    linhas.push({
      linha: inicio + i + 2,
      cliente: {
        tipo: doc?.length === 14 || /JURIDICA/.test(normalizarNome(tipoPessoa ?? '')) ? 'pj' : 'pf',
        nome: nome.slice(0, 200),
        documento: doc,
        data_nascimento: data(g('DATANASC')),
        profissao: texto(g('PROFISSAO')),
        email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null,
        telefone: unicos[0] ?? null,
        cep: cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : null,
        logradouro: texto(g('RUA')),
        numero: texto(g('NUMERO')),
        complemento: texto(g('COMPLEMENTO')),
        bairro: texto(g('BAIRRO')),
        cidade: texto(g('CIDADE')),
        uf: /^[A-Za-z]{2}$/.test(texto(g('UF')) ?? '') ? texto(g('UF'))!.toUpperCase() : null,
        observacoes: obs.length ? obs.join('; ') : null,
      },
      produto: texto(g('PRODUTO')),
      numero: numeroApolice(num).slice(0, 60),
      classe,
      seguradora: normalizarNome(texto(g('SEGURADORA')) ?? ''),
      inicio: data(g('INICIO')),
      fim: data(g('TERMINO')),
      percentualComissao: numero(g('COMAPO')),
      percentualIof: numero(g('IOF')),
      iof: numero(g('VALORIOF')),
      premioLiquido: numero(g('PRLIQUIDO')),
      comissaoPlanilha: numero(g('COMCORRETOR')),
      corretores,
      formaPagamento: formaPagamento(g('COBRANCA')),
      parcelas: Math.min(24, Math.max(1, Math.round(numero(g('PARCELAS'))) || 1)),
      status: temStatus ? normalizarNome(texto(g('STATUS')) ?? '') : 'EMITIDA',
      veiculo: veiculoDoDetalhe(texto(g('DETALHE'))),
      consorcio: /CONSORCIO/.test(classe),
    })
  })
  return { ok: true, linhas, ignoradas }
}
