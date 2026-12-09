import 'server-only'
import ExcelJS from 'exceljs'

export type LinhaRenovacao = {
  cliente: string
  ramo: string
  seguradora: string
  numero: string | null
  inicio_vigencia: string
  fim_vigencia: string
  premio_total: number | string | null
  corretores: string | null
  etapa_renovacao: string | null
  telefone: string | null
}

const ETAPA: Record<string, string> = {
  a_iniciar: 'A iniciar',
  em_cotacao: 'Em cotação',
  proposta_enviada: 'Proposta enviada',
  renovada: 'Renovada',
  perdida: 'Perdida',
  nao_renovar: 'Não renovar',
}

const MARINHO = 'FF26265B'
const LARANJA = 'FFFE5C01'
const GELO = 'FFF7F7F9'
const BRANCO = 'FFFFFFFF'

const data = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}
const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Planilha das renovações na identidade da Bússola (marinho e laranja, fonte Poppins). */
export async function planilhaRenovacoes(
  linhas: LinhaRenovacao[],
  inicio: string,
  fim: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Bússola · Uniforte Seguros'
  wb.created = new Date()
  const ws = wb.addWorksheet('Renovações', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const fonte = { name: 'Poppins', size: 10 }
  ws.columns = [
    { key: 'fim', width: 16 },
    { key: 'cliente', width: 42 },
    { key: 'ramo', width: 24 },
    { key: 'seguradora', width: 24 },
    { key: 'numero', width: 22 },
    { key: 'inicio', width: 14 },
    { key: 'premio', width: 16 },
    { key: 'corretores', width: 36 },
    { key: 'etapa', width: 18 },
    { key: 'telefone', width: 18 },
  ]

  ws.mergeCells('A1:J1')
  const titulo = ws.getCell('A1')
  titulo.value = 'Renovações dos próximos 3 meses'
  titulo.font = { name: 'Poppins', size: 16, bold: true, color: { argb: BRANCO } }
  titulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MARINHO } }
  titulo.alignment = { vertical: 'middle', indent: 1 }
  ws.getRow(1).height = 34

  ws.mergeCells('A2:J2')
  const sub = ws.getCell('A2')
  sub.value = `Apólices que vencem de ${dataBr(inicio)} a ${dataBr(fim)} · ${linhas.length} apólice(s) · Bússola · Uniforte Seguros`
  sub.font = { ...fonte, color: { argb: BRANCO } }
  sub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MARINHO } }
  sub.alignment = { vertical: 'middle', indent: 1 }
  ws.getRow(2).height = 20

  // Faixa laranja (destaque da marca).
  ws.mergeCells('A3:J3')
  ws.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LARANJA } }
  ws.getRow(3).height = 4

  const cab = ws.getRow(4)
  cab.values = [
    'Fim da vigência',
    'Cliente',
    'Ramo',
    'Seguradora',
    'Nº da apólice',
    'Início',
    'Prêmio total',
    'Corretores',
    'Renovação',
    'Telefone',
  ]
  cab.height = 22
  cab.eachCell((c) => {
    c.font = { ...fonte, bold: true, color: { argb: MARINHO } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEF4' } }
    c.alignment = { vertical: 'middle' }
    c.border = { bottom: { style: 'thin', color: { argb: MARINHO } } }
  })

  linhas.forEach((l, i) => {
    const r = ws.addRow({
      fim: data(l.fim_vigencia),
      cliente: l.cliente,
      ramo: l.ramo,
      seguradora: l.seguradora,
      numero: l.numero ?? '',
      inicio: data(l.inicio_vigencia),
      premio: l.premio_total === null ? null : Number(l.premio_total),
      corretores: l.corretores ?? '',
      etapa: ETAPA[l.etapa_renovacao ?? ''] ?? '',
      telefone: l.telefone ?? '',
    })
    r.font = fonte
    r.getCell('fim').numFmt = 'dd/mm/yyyy'
    r.getCell('inicio').numFmt = 'dd/mm/yyyy'
    r.getCell('premio').numFmt = '"R$" #,##0.00'
    if (i % 2 === 1)
      r.eachCell({ includeEmpty: true }, (c) => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GELO } }
      })
  })
  if (linhas.length) {
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + linhas.length, column: 10 } }
    const total = ws.addRow({
      cliente: 'Total',
      premio: { formula: `SUM(G5:G${4 + linhas.length})` },
    })
    total.font = { ...fonte, bold: true }
    total.getCell('premio').numFmt = '"R$" #,##0.00'
    total.eachCell((c) => (c.border = { top: { style: 'thin', color: { argb: MARINHO } } }))
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}
