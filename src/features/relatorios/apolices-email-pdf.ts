import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import type { ApoliceCadastradaEmail } from '@/features/emails/modelos'
import {
  ancoraAzul,
  logoNegativa,
  poppinsBold,
  poppinsLight,
  poppinsMedium,
  poppinsRegular,
} from './ativos/uniforte'

// Relatório em PDF das apólices cadastradas pelo e-mail (Módulo 40), na identidade visual da
// Uniforte: azul #26265B, laranja #FE5C01 com moderação, Poppins, logo negativa no topo azul,
// âncora oficial como marca d'água e o slogan no rodapé.

const AZUL = rgb(0x26 / 255, 0x26 / 255, 0x5b / 255)
const AZUL_CLARO = rgb(0x4f / 255, 0x4f / 255, 0x97 / 255)
const LARANJA = rgb(0xfe / 255, 0x5c / 255, 0x01 / 255)
const CINZA_CLARO = rgb(0xea / 255, 0xea / 255, 0xea / 255)
const BRANCO = rgb(1, 1, 1)

// A4 deitado
const LARGURA = 841.89
const ALTURA = 595.28
const MARGEM = 36

type Fontes = { regular: PDFFont; medio: PDFFont; negrito: PDFFont; leve: PDFFont }

const COLUNAS: { titulo: string; largura: number }[] = [
  { titulo: 'Cliente', largura: 150 },
  { titulo: 'Seguradora / ramo', largura: 92 },
  { titulo: 'Apólice', largura: 118 },
  { titulo: 'Vigência', largura: 92 },
  { titulo: 'Comissão', largura: 70 },
  { titulo: 'Parceiro', largura: 82 },
  { titulo: 'Corretores', largura: 90 },
  { titulo: 'Prêmio líquido', largura: 75 },
]

const br = (iso: string) => iso.split('-').reverse().join('/')
const pct = (v: number | null) =>
  v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
const reais = (v: number | null) =>
  v ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'não informado'

/** Quebra o texto em linhas que cabem na largura (no máximo `max` linhas, com reticências). */
function quebrar(texto: string, fonte: PDFFont, tamanho: number, largura: number, max = 3) {
  const palavras = texto.split(/\s+/).filter(Boolean)
  const linhas: string[] = []
  let atual = ''
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p
    if (fonte.widthOfTextAtSize(teste, tamanho) <= largura) atual = teste
    else {
      if (atual) linhas.push(atual)
      atual = p
      while (fonte.widthOfTextAtSize(atual, tamanho) > largura && atual.length > 1)
        atual = atual.slice(0, -1)
    }
  }
  if (atual) linhas.push(atual)
  if (linhas.length > max) {
    const corte = linhas.slice(0, max)
    corte[max - 1] = `${corte[max - 1]!.replace(/.{0,2}$/, '')}…`
    return corte
  }
  return linhas
}

function celulas(a: ApoliceCadastradaEmail) {
  return [
    a.cliente,
    `${a.seguradora} · ${a.ramo}`,
    a.numero ?? '—',
    `${br(a.inicio)} a ${br(a.fim)}`,
    `${pct(a.percentualComissao)}${a.origemComissao ? ` (${a.origemComissao})` : ''}`,
    a.parceiro ? `${a.parceiro} ${pct(a.percentualParceiro)}` : '—',
    a.corretores ?? '—',
    reais(a.premioLiquido),
  ]
}

async function novaPagina(
  doc: PDFDocument,
  f: Fontes,
  imagens: {
    logo: Awaited<ReturnType<PDFDocument['embedPng']>>
    ancora: Awaited<ReturnType<PDFDocument['embedPng']>>
  },
  data: string,
  primeira: boolean,
) {
  const p = doc.addPage([LARGURA, ALTURA])
  // Marca d'água: âncora azul a 6%, saindo pelo canto inferior direito.
  const altAncora = ALTURA * 0.9
  const larAncora = (imagens.ancora.width / imagens.ancora.height) * altAncora
  p.drawImage(imagens.ancora, {
    x: LARGURA - larAncora * 0.72,
    y: -altAncora * 0.18,
    width: larAncora,
    height: altAncora,
    opacity: 0.06,
  })
  // Faixa azul do topo com a logo negativa.
  const altFaixa = primeira ? 92 : 56
  p.drawRectangle({ x: 0, y: ALTURA - altFaixa, width: LARGURA, height: altFaixa, color: AZUL })
  p.drawRectangle({ x: 0, y: ALTURA - altFaixa - 3, width: LARGURA, height: 3, color: LARANJA })
  const altLogo = primeira ? 58 : 34
  const larLogo = (imagens.logo.width / imagens.logo.height) * altLogo
  p.drawImage(imagens.logo, {
    x: LARGURA - MARGEM - larLogo,
    y: ALTURA - altFaixa + (altFaixa - altLogo) / 2,
    width: larLogo,
    height: altLogo,
  })
  if (primeira) {
    p.drawText('R E L A T Ó R I O   B Ú S S O L A', {
      x: MARGEM,
      y: ALTURA - 32,
      size: 8,
      font: f.leve,
      color: BRANCO,
    })
    p.drawText('Apólices cadastradas pelo e-mail', {
      x: MARGEM,
      y: ALTURA - 58,
      size: 20,
      font: f.negrito,
      color: BRANCO,
    })
    p.drawText(`Conferência de comissão · ${br(data)}`, {
      x: MARGEM,
      y: ALTURA - 76,
      size: 10,
      font: f.regular,
      color: BRANCO,
    })
  } else {
    p.drawText('Apólices cadastradas pelo e-mail (continuação)', {
      x: MARGEM,
      y: ALTURA - 34,
      size: 12,
      font: f.medio,
      color: BRANCO,
    })
  }
  return { pagina: p, topo: ALTURA - altFaixa - 3 }
}

function cabecalhoTabela(p: PDFPage, f: Fontes, y: number) {
  const alt = 22
  p.drawRectangle({
    x: MARGEM,
    y: y - alt,
    width: LARGURA - 2 * MARGEM,
    height: alt,
    color: AZUL_CLARO,
  })
  let x = MARGEM + 6
  for (const c of COLUNAS) {
    p.drawText(c.titulo, { x, y: y - 15, size: 8.5, font: f.medio, color: BRANCO })
    x += c.largura
  }
  return y - alt
}

function rodape(p: PDFPage, f: Fontes, n: number, total: number) {
  // O slogan já está na logo do topo; o rodapé leva só a página.
  const txt = `Página ${n} de ${total} · Bússola · Uniforte Seguros`
  p.drawText(txt, {
    x: LARGURA - MARGEM - f.regular.widthOfTextAtSize(txt, 8),
    y: 18,
    size: 8,
    font: f.regular,
    color: AZUL,
  })
}

/** Gera o PDF (bytes) do relatório das apólices cadastradas pelo e-mail. */
export async function relatorioApolicesEmailPdf(
  itens: ApoliceCadastradaEmail[],
  data: string,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle('Apólices cadastradas pelo e-mail — conferência de comissão')
  doc.setAuthor('Bússola · Uniforte Seguros')
  const b = (s: string) => Uint8Array.from(Buffer.from(s, 'base64'))
  const f: Fontes = {
    regular: await doc.embedFont(b(poppinsRegular), { subset: true }),
    medio: await doc.embedFont(b(poppinsMedium), { subset: true }),
    negrito: await doc.embedFont(b(poppinsBold), { subset: true }),
    leve: await doc.embedFont(b(poppinsLight), { subset: true }),
  }
  const imagens = {
    logo: await doc.embedPng(b(logoNegativa)),
    ancora: await doc.embedPng(b(ancoraAzul)),
  }

  let { pagina, topo } = await novaPagina(doc, f, imagens, data, true)
  let y = topo - 22
  pagina.drawText(
    'O Bússola cadastrou estas apólices a partir dos e-mails enviados aos segurados. "Informada" = a comissão veio no PDF ou num e-mail anterior; "padrão" = a mais comum da seguradora e do ramo. Confira e ajuste o que estiver diferente.',
    {
      x: MARGEM,
      y,
      size: 9,
      font: f.regular,
      color: AZUL,
      maxWidth: LARGURA - 2 * MARGEM,
      lineHeight: 12,
    },
  )
  y -= 34
  pagina.drawText(`${itens.length} apólice(s)`, {
    x: MARGEM,
    y,
    size: 11,
    font: f.negrito,
    color: LARANJA,
  })
  y -= 12
  y = cabecalhoTabela(pagina, f, y)

  let i = 0
  for (const a of itens) {
    const valores = celulas(a)
    const linhas = valores.map((v, k) =>
      quebrar(v, k === 0 ? f.medio : f.regular, 8.5, COLUNAS[k]!.largura - 10),
    )
    const alt = Math.max(...linhas.map((l) => l.length)) * 11 + 10
    if (y - alt < 44) {
      ;({ pagina, topo } = await novaPagina(doc, f, imagens, data, false))
      y = cabecalhoTabela(pagina, f, topo - 16)
    }
    if (i % 2 === 1)
      pagina.drawRectangle({
        x: MARGEM,
        y: y - alt,
        width: LARGURA - 2 * MARGEM,
        height: alt,
        color: CINZA_CLARO,
        opacity: 0.6,
      })
    let x = MARGEM + 6
    linhas.forEach((ls, k) => {
      ls.forEach((l, n) =>
        pagina.drawText(l, {
          x,
          y: y - 14 - n * 11,
          size: 8.5,
          font: k === 0 ? f.medio : f.regular,
          color: AZUL,
        }),
      )
      x += COLUNAS[k]!.largura
    })
    y -= alt
    i++
  }
  const total = doc.getPageCount()
  doc.getPages().forEach((p, i) => rodape(p, f, i + 1, total))
  return doc.save()
}
