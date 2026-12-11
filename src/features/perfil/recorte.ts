// Recorte da foto do perfil (Módulo 29A): funções puras, para testar.

export type Recorte = { sx: number; sy: number; lado: number }

/**
 * Parte da imagem que aparece no círculo. A imagem cobre o círculo com zoom 1 (lado menor =
 * diâmetro); zoom aumenta; deslocamento (em px da tela, -∞..∞) move a imagem e é limitado para
 * nunca mostrar fundo vazio.
 */
export function calcularRecorte(p: {
  largura: number
  altura: number
  zoom: number
  deslocX: number
  deslocY: number
  diametro: number
}): Recorte {
  const zoom = Math.min(Math.max(p.zoom, 1), 4)
  const lado = Math.min(p.largura, p.altura) / zoom
  // px da tela → px da imagem
  const escala = lado / p.diametro
  const cx = p.largura / 2 - p.deslocX * escala
  const cy = p.altura / 2 - p.deslocY * escala
  const sx = Math.min(Math.max(cx - lado / 2, 0), p.largura - lado)
  const sy = Math.min(Math.max(cy - lado / 2, 0), p.altura - lado)
  return { sx, sy, lado }
}

/** Deslocamento máximo (em px da tela) para o recorte não sair da imagem. */
export function limitarDeslocamento(p: {
  largura: number
  altura: number
  zoom: number
  deslocX: number
  deslocY: number
  diametro: number
}) {
  const r = calcularRecorte(p)
  const escala = r.lado / p.diametro
  return {
    deslocX: (p.largura / 2 - (r.sx + r.lado / 2)) / escala,
    deslocY: (p.altura / 2 - (r.sy + r.lado / 2)) / escala,
  }
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return (
    (partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1]![0] : '')
  ).toUpperCase()
}

/** Mensagem para compartilhar o app (WhatsApp ou o compartilhar do celular). */
export function mensagemCompartilhar(url: string) {
  return `Use o Bússola, o sistema da nossa corretora: ${url}`
}

export function linkWhatsApp(url: string) {
  return `https://wa.me/?text=${encodeURIComponent(mensagemCompartilhar(url))}`
}
