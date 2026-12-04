/**
 * Leitura de planilhas no navegador, sem biblioteca externa:
 * - CSV (separador ; , ou tab, com aspas), em UTF-8 ou Windows-1252;
 * - XLSX (Excel 2007+): o arquivo é um ZIP com XML; lemos a 1ª aba.
 * Devolve uma matriz de células (texto ou número). Datas do Excel chegam como número de série.
 */

export type Celula = string | number | null
export type Planilha = Celula[][]

// ------------------------------------------------------------------------------------
// CSV
// ------------------------------------------------------------------------------------
function detectarSeparador(texto: string) {
  const primeira = texto.split(/\r?\n/, 1)[0] ?? ''
  const contar = (c: string) => primeira.split(c).length - 1
  const opcoes: [string, number][] = [
    [';', contar(';')],
    ['\t', contar('\t')],
    [',', contar(',')],
  ]
  opcoes.sort((a, b) => b[1] - a[1])
  return opcoes[0][1] > 0 ? opcoes[0][0] : ';'
}

export function lerCsv(texto: string): Planilha {
  const t = texto.replace(/^﻿/, '')
  const sep = detectarSeparador(t)
  const linhas: Planilha = []
  let linha: Celula[] = []
  let campo = ''
  let aspas = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (aspas) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          campo += '"'
          i++
        } else aspas = false
      } else campo += c
      continue
    }
    if (c === '"' && campo === '') aspas = true
    else if (c === sep) {
      linha.push(campo)
      campo = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      linha.push(campo)
      linhas.push(linha)
      linha = []
      campo = ''
    } else campo += c
  }
  if (campo !== '' || linha.length) {
    linha.push(campo)
    linhas.push(linha)
  }
  return linhas
}

/** Texto do CSV: tenta UTF-8; se aparecer caractere inválido, lê como Windows-1252 (Excel brasileiro). */
export function decodificarTexto(bytes: ArrayBuffer) {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  if (!utf8.includes('�')) return utf8
  return new TextDecoder('windows-1252').decode(bytes)
}

// ------------------------------------------------------------------------------------
// ZIP (só o necessário para XLSX)
// ------------------------------------------------------------------------------------
async function inflar(dados: Uint8Array): Promise<Uint8Array> {
  const entrada = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(dados)
      c.close()
    },
  })
  const fluxo = entrada.pipeThrough(
    new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<
      Uint8Array,
      Uint8Array
    >,
  )
  return new Uint8Array(await new Response(fluxo).arrayBuffer())
}

async function lerZip(buffer: ArrayBuffer): Promise<Map<string, () => Promise<string>>> {
  const v = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  // Fim do diretório central: assinatura 0x06054b50, procurada de trás para frente.
  let fim = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      fim = i
      break
    }
  }
  if (fim < 0) throw new Error('Arquivo XLSX inválido.')
  const total = v.getUint16(fim + 10, true)
  let pos = v.getUint32(fim + 16, true)
  const arquivos = new Map<string, () => Promise<string>>()
  const decodificador = new TextDecoder('utf-8')
  for (let n = 0; n < total; n++) {
    if (v.getUint32(pos, true) !== 0x02014b50) break
    const metodo = v.getUint16(pos + 10, true)
    const tamanhoComprimido = v.getUint32(pos + 20, true)
    const tamNome = v.getUint16(pos + 28, true)
    const tamExtra = v.getUint16(pos + 30, true)
    const tamComentario = v.getUint16(pos + 32, true)
    const local = v.getUint32(pos + 42, true)
    const nome = decodificador.decode(bytes.subarray(pos + 46, pos + 46 + tamNome))
    arquivos.set(nome, async () => {
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
      const dados = bytes.subarray(inicio, inicio + tamanhoComprimido)
      const conteudo = metodo === 0 ? dados : await inflar(dados)
      return decodificador.decode(conteudo)
    })
    pos += 46 + tamNome + tamExtra + tamComentario
  }
  return arquivos
}

// ------------------------------------------------------------------------------------
// XLSX
// ------------------------------------------------------------------------------------
function colunaParaIndice(ref: string) {
  const letras = ref.replace(/\d+/g, '')
  let n = 0
  for (const l of letras) n = n * 26 + (l.charCodeAt(0) - 64)
  return n - 1
}

function textoDe(el: Element) {
  // Texto rico (<r><t>) ou simples (<t>).
  const partes = Array.from(el.getElementsByTagName('t')).map((t) => t.textContent ?? '')
  return partes.join('')
}

export async function lerXlsx(buffer: ArrayBuffer): Promise<Planilha> {
  const zip = await lerZip(buffer)
  const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml')

  const compartilhados: string[] = []
  const ss = zip.get('xl/sharedStrings.xml')
  if (ss) {
    const doc = xml(await ss())
    for (const si of Array.from(doc.getElementsByTagName('si'))) compartilhados.push(textoDe(si))
  }

  // 1ª aba pela ordem do workbook.
  let caminho = 'xl/worksheets/sheet1.xml'
  const wb = zip.get('xl/workbook.xml')
  const rels = zip.get('xl/_rels/workbook.xml.rels')
  if (wb && rels) {
    const primeira = xml(await wb()).getElementsByTagName('sheet')[0]
    const rid =
      primeira?.getAttribute('r:id') ??
      primeira?.getAttributeNS(
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'id',
      )
    const rel = Array.from(xml(await rels()).getElementsByTagName('Relationship')).find(
      (r) => r.getAttribute('Id') === rid,
    )
    const alvo = rel?.getAttribute('Target')
    if (alvo) caminho = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, '')}`
  }
  const aba = zip.get(caminho)
  if (!aba) throw new Error('Não encontrei a primeira aba da planilha.')
  const doc = xml(await aba())

  const linhas: Planilha = []
  for (const row of Array.from(doc.getElementsByTagName('row'))) {
    const r = Number(row.getAttribute('r') ?? linhas.length + 1) - 1
    const linha: Celula[] = []
    for (const c of Array.from(row.getElementsByTagName('c'))) {
      const ref = c.getAttribute('r')
      const col = ref ? colunaParaIndice(ref) : linha.length
      const tipo = c.getAttribute('t')
      const v = c.getElementsByTagName('v')[0]?.textContent ?? null
      let valor: Celula = null
      if (tipo === 's' && v !== null) valor = compartilhados[Number(v)] ?? ''
      else if (tipo === 'inlineStr') valor = textoDe(c)
      else if (tipo === 'str' || tipo === 'b') valor = v
      else if (v !== null) valor = Number.isFinite(Number(v)) ? Number(v) : v
      linha[col] = valor
    }
    for (let i = 0; i < linha.length; i++) if (linha[i] === undefined) linha[i] = null
    linhas[r] = linha
  }
  for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = []
  return linhas
}

/** Lê o arquivo escolhido pelo usuário (CSV ou XLSX). */
export async function lerPlanilha(arquivo: File): Promise<Planilha> {
  const buffer = await arquivo.arrayBuffer()
  const nome = arquivo.name.toLowerCase()
  if (nome.endsWith('.xlsx') || nome.endsWith('.xlsm')) return lerXlsx(buffer)
  if (nome.endsWith('.xls'))
    throw new Error('Formato .xls antigo: abra no Excel e salve como .xlsx ou .csv.')
  if (nome.endsWith('.pdf'))
    throw new Error('PDF não pode ser lido automaticamente: lance os recebimentos à mão.')
  return lerCsv(decodificarTexto(buffer))
}
