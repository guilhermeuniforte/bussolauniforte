// @vitest-environment jsdom
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import {
  baixaSchema,
  estornoSchema,
  lerData,
  lerValor,
  mapearLinhas,
  recebimentoSchema,
} from './esquemas'
import { decodificarTexto, lerCsv, lerXlsx } from './planilha'

const id = '10000000-0000-4000-8000-000000000001'

describe('leitura de valores e datas da planilha', () => {
  it('entende os formatos de valor mais comuns', () => {
    expect(lerValor('1.234,56')).toBe(1234.56)
    expect(lerValor('1234.56')).toBe(1234.56)
    expect(lerValor('R$ 10,00')).toBe(10)
    expect(lerValor('-R$ 30,00')).toBe(-30)
    expect(lerValor('(15,50)')).toBe(-15.5)
    expect(lerValor('1,234.56')).toBe(1234.56)
    expect(lerValor(99.999)).toBe(100)
    expect(lerValor('')).toBeNull()
    expect(lerValor('abc')).toBeNull()
  })

  it('entende datas brasileiras, ISO e o número de série do Excel', () => {
    expect(lerData('05/12/2026')).toBe('2026-12-05')
    expect(lerData('5/1/26')).toBe('2026-01-05')
    expect(lerData('2026-12-05T10:00')).toBe('2026-12-05')
    expect(lerData(46361)).toBe('2026-12-05')
    expect(lerData('31/02/2026')).toBeNull()
  })
})

describe('mapeamento das colunas', () => {
  const planilha = [
    ['MAPA DE COMISSÃO — UNIFORTE', null, null, null],
    ['Apólice', 'Segurado', 'Parcela', 'Comissão'],
    ['F8-1', 'Cliente A', '1/4', '30,00'],
    ['F8-2', 'Cliente B', '2', -12.5],
    [null, null, null, null],
    ['TOTAL', null, null, '17,50'],
    ['', 'sem apólice', '', '5,00'],
  ]
  it('lê a partir da linha do cabeçalho e pula totais e linhas vazias', () => {
    const r = mapearLinhas(planilha, 2, {
      apolice: 'Apólice',
      valor: 'Comissão',
      parcela: 'Parcela',
      cliente: 'Segurado',
    })
    expect(r.linhas).toEqual([
      {
        linha: 3,
        apolice: 'F8-1',
        valor: 30,
        parcela: 1,
        endosso: null,
        data: null,
        cliente: 'Cliente A',
      },
      {
        linha: 4,
        apolice: 'F8-2',
        valor: -12.5,
        parcela: 2,
        endosso: null,
        data: null,
        cliente: 'Cliente B',
      },
    ])
    expect(r.puladas).toBe(2)
  })
})

describe('formulários do financeiro', () => {
  it('estorno por valor exige o valor; os outros métodos não', () => {
    const base = { apolice_id: id, data: '04/12/2026', cancelar_parcelas: 'on' }
    expect(estornoSchema.safeParse({ ...base, metodo: 'valor', valor: '' }).success).toBe(false)
    expect(estornoSchema.parse({ ...base, metodo: 'valor', valor: 'R$ 77,50' })).toMatchObject({
      valor: 77.5,
      data: '2026-12-04',
      cancelar_parcelas: true,
    })
    expect(estornoSchema.parse({ ...base, metodo: 'pro_rata' }).valor).toBeNull()
  })

  it('recebimento aceita valor negativo (estorno) e baixa exige parcelas', () => {
    expect(
      recebimentoSchema.parse({ id, valor_recebido: '-30,00', data_recebimento: '01/12/2026' }),
    ).toMatchObject({ valor_recebido: -30, data_recebimento: '2026-12-01' })
    expect(baixaSchema.safeParse({ ids: [], data_pagamento: '01/12/2026' }).success).toBe(false)
  })
})

describe('planilhas', () => {
  it('CSV com ponto e vírgula, aspas e acentos em Windows-1252', () => {
    const texto = 'Apólice;Valor\r\n"F8-1";"1.234,56"\r\n"A;B";"x ""y"""\r\n'
    expect(lerCsv(texto)).toEqual([
      ['Apólice', 'Valor'],
      ['F8-1', '1.234,56'],
      ['A;B', 'x "y"'],
    ])
    const latin1 = new Uint8Array([0x41, 0x70, 0xf3, 0x6c, 0x69, 0x63, 0x65]) // "Apólice" em 1252
    expect(decodificarTexto(latin1.buffer)).toBe('Apólice')
  })

  it('XLSX: lê a primeira aba com textos compartilhados e números', async () => {
    const arquivos: Record<string, string> = {
      'xl/workbook.xml':
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Mapa" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="x"/></Relationships>',
      'xl/sharedStrings.xml':
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Apólice</t></si><si><t>Comissão</t></si><si><r><t>F8</t></r><r><t>-1</t></r></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>30.5</v></c></row></sheetData></worksheet>',
    }
    expect(await lerXlsx(montarZip(arquivos))).toEqual([
      ['Apólice', 'Comissão'],
      ['F8-1', null, 30.5],
    ])
  })
})

/** ZIP mínimo (deflate) só para o teste. */
function montarZip(arquivos: Record<string, string>): ArrayBuffer {
  const enc = new TextEncoder()
  const locais: Uint8Array[] = []
  const centrais: Uint8Array[] = []
  let deslocamento = 0
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const n = enc.encode(nome)
    const dados = new Uint8Array(deflateRawSync(enc.encode(conteudo)))
    const local = new Uint8Array(30 + n.length + dados.length)
    const vl = new DataView(local.buffer)
    vl.setUint32(0, 0x04034b50, true)
    vl.setUint16(8, 8, true)
    vl.setUint32(18, dados.length, true)
    vl.setUint16(26, n.length, true)
    local.set(n, 30)
    local.set(dados, 30 + n.length)
    const central = new Uint8Array(46 + n.length)
    const vc = new DataView(central.buffer)
    vc.setUint32(0, 0x02014b50, true)
    vc.setUint16(10, 8, true)
    vc.setUint32(20, dados.length, true)
    vc.setUint16(28, n.length, true)
    vc.setUint32(42, deslocamento, true)
    central.set(n, 46)
    locais.push(local)
    centrais.push(central)
    deslocamento += local.length
  }
  const tamCentral = centrais.reduce((s, c) => s + c.length, 0)
  const fim = new Uint8Array(22)
  const vf = new DataView(fim.buffer)
  vf.setUint32(0, 0x06054b50, true)
  vf.setUint16(8, centrais.length, true)
  vf.setUint16(10, centrais.length, true)
  vf.setUint32(12, tamCentral, true)
  vf.setUint32(16, deslocamento, true)
  const total = new Uint8Array(deslocamento + tamCentral + 22)
  let p = 0
  for (const b of [...locais, ...centrais, fim]) {
    total.set(b, p)
    p += b.length
  }
  return total.buffer
}
