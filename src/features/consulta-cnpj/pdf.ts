import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import type { DadosCnpj } from '@/integrations/dados-publicos/brasilapi'
import {
  ancoraAzul,
  logoNegativa,
  poppinsBold,
  poppinsLight,
  poppinsMedium,
  poppinsRegular,
} from '@/features/relatorios/ativos/uniforte'
import { formatarCnpj, secoesConsulta } from './formato'

// Comprovante da consulta de CNPJ (Módulo 44), na identidade visual da Uniforte (A4 em pé).
// Não substitui o cartão oficial da Receita Federal.

const AZUL = rgb(0x26 / 255, 0x26 / 255, 0x5b / 255)
const AZUL_CLARO = rgb(0x4f / 255, 0x4f / 255, 0x97 / 255)
const LARANJA = rgb(0xfe / 255, 0x5c / 255, 0x01 / 255)
const CINZA = rgb(0xea / 255, 0xea / 255, 0xea / 255)
const BRANCO = rgb(1, 1, 1)
const LARGURA = 595.28
const ALTURA = 841.89
const MARGEM = 40
const COL_ROTULO = 150

type Fontes = { regular: PDFFont; medio: PDFFont; negrito: PDFFont; leve: PDFFont }

function quebrar(texto: string, fonte: PDFFont, tamanho: number, largura: number) {
  const linhas: string[] = []
  let atual = ''
  for (const p of texto.split(/\s+/).filter(Boolean)) {
    const teste = atual ? `${atual} ${p}` : p
    if (fonte.widthOfTextAtSize(teste, tamanho) <= largura) atual = teste
    else {
      if (atual) linhas.push(atual)
      atual = p
    }
  }
  if (atual) linhas.push(atual)
  return linhas.length ? linhas : ['']
}

/** Gera o PDF (bytes) da consulta de CNPJ. */
export async function consultaCnpjPdf(
  cnpj: string,
  d: DadosCnpj,
  quando: Date,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(`Consulta CNPJ ${formatarCnpj(cnpj)} — ${d.razaoSocial}`)
  doc.setAuthor('Bússola · Uniforte Seguros')
  const b = (s: string) => Uint8Array.from(Buffer.from(s, 'base64'))
  const f: Fontes = {
    regular: await doc.embedFont(b(poppinsRegular), { subset: true }),
    medio: await doc.embedFont(b(poppinsMedium), { subset: true }),
    negrito: await doc.embedFont(b(poppinsBold), { subset: true }),
    leve: await doc.embedFont(b(poppinsLight), { subset: true }),
  }
  const logo = await doc.embedPng(b(logoNegativa))
  const ancora = await doc.embedPng(b(ancoraAzul))
  const dataTxt = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(quando)

  const paginas: PDFPage[] = []
  const nova = (primeira: boolean) => {
    const p = doc.addPage([LARGURA, ALTURA])
    paginas.push(p)
    const altA = ALTURA * 0.6
    const larA = (ancora.width / ancora.height) * altA
    p.drawImage(ancora, {
      x: LARGURA - larA * 0.7,
      y: -altA * 0.15,
      width: larA,
      height: altA,
      opacity: 0.06,
    })
    const faixa = primeira ? 110 : 50
    p.drawRectangle({ x: 0, y: ALTURA - faixa, width: LARGURA, height: faixa, color: AZUL })
    p.drawRectangle({ x: 0, y: ALTURA - faixa - 3, width: LARGURA, height: 3, color: LARANJA })
    const altL = primeira ? 60 : 30
    const larL = (logo.width / logo.height) * altL
    p.drawImage(logo, {
      x: LARGURA - MARGEM - larL,
      y: ALTURA - faixa + (faixa - altL) / 2,
      width: larL,
      height: altL,
    })
    if (primeira) {
      p.drawText('C O N S U L T A   C N P J', {
        x: MARGEM,
        y: ALTURA - 38,
        size: 8,
        font: f.leve,
        color: BRANCO,
      })
      const titulo = quebrar(d.razaoSocial, f.negrito, 15, LARGURA - 2 * MARGEM - larL - 20).slice(
        0,
        2,
      )
      titulo.forEach((t, i) =>
        p.drawText(t, {
          x: MARGEM,
          y: ALTURA - 62 - i * 18,
          size: 15,
          font: f.negrito,
          color: BRANCO,
        }),
      )
      p.drawText(`CNPJ ${formatarCnpj(cnpj)} · consultado em ${dataTxt}`, {
        x: MARGEM,
        y: ALTURA - 98,
        size: 9,
        font: f.regular,
        color: BRANCO,
      })
    } else {
      p.drawText(`${d.razaoSocial} (continuação)`.slice(0, 70), {
        x: MARGEM,
        y: ALTURA - 30,
        size: 11,
        font: f.medio,
        color: BRANCO,
      })
    }
    return { p, y: ALTURA - faixa - 3 - 24 }
  }

  let { p, y } = nova(true)
  for (const secao of secoesConsulta(cnpj, d)) {
    if (y < 120) ({ p, y } = nova(false))
    p.drawRectangle({
      x: MARGEM,
      y: y - 18,
      width: LARGURA - 2 * MARGEM,
      height: 20,
      color: AZUL_CLARO,
    })
    p.drawText(secao.titulo, { x: MARGEM + 8, y: y - 12, size: 10, font: f.medio, color: BRANCO })
    y -= 30
    for (const l of secao.linhas) {
      const valor = quebrar(l.valor, f.regular, 9.5, LARGURA - 2 * MARGEM - COL_ROTULO - 8)
      const altura = valor.length * 13 + 6
      if (y - altura < 50) ({ p, y } = nova(false))
      if (l.rotulo)
        p.drawText(l.rotulo, {
          x: MARGEM + 8,
          y: y - 10,
          size: 8.5,
          font: f.medio,
          color: AZUL_CLARO,
        })
      valor.forEach((v, i) =>
        p.drawText(v, {
          x: MARGEM + COL_ROTULO,
          y: y - 10 - i * 13,
          size: 9.5,
          font: f.regular,
          color: AZUL,
        }),
      )
      y -= altura
      p.drawLine({
        start: { x: MARGEM, y: y + 2 },
        end: { x: LARGURA - MARGEM, y: y + 2 },
        thickness: 0.5,
        color: CINZA,
      })
    }
    y -= 14
  }
  paginas.forEach((pg, i) => {
    const txt = `Página ${i + 1} de ${paginas.length} · Dados públicos (BrasilAPI / CNPJ.ws) · não substitui o comprovante oficial da Receita Federal`
    pg.drawText(txt, { x: MARGEM, y: 22, size: 7, font: f.regular, color: AZUL })
  })
  return doc.save()
}
