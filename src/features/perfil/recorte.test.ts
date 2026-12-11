import { describe, expect, it } from 'vitest'
import { calcularRecorte, iniciais, limitarDeslocamento, linkWhatsApp } from './recorte'

describe('foto do perfil e compartilhar (Módulo 29A)', () => {
  const base = { largura: 1200, altura: 800, diametro: 240 }
  it('sem zoom, o círculo pega o quadrado central do lado menor', () => {
    expect(calcularRecorte({ ...base, zoom: 1, deslocX: 0, deslocY: 0 })).toEqual({
      sx: 200,
      sy: 0,
      lado: 800,
    })
  })
  it('zoom 2 corta pela metade e o arraste não passa da borda', () => {
    const r = calcularRecorte({ ...base, zoom: 2, deslocX: 10_000, deslocY: 0 })
    expect(r).toEqual({ sx: 0, sy: 200, lado: 400 })
    const d = limitarDeslocamento({ ...base, zoom: 2, deslocX: 10_000, deslocY: 0 })
    expect(d.deslocX).toBeCloseTo(240)
  })
  it('iniciais e link do WhatsApp', () => {
    expect(iniciais('Guilherme Gomes Ferreira')).toBe('GF')
    expect(iniciais('Francisco')).toBe('F')
    expect(linkWhatsApp('https://bussolauniforte.vercel.app')).toBe(
      'https://wa.me/?text=Use%20o%20B%C3%BAssola%2C%20o%20sistema%20da%20nossa%20corretora%3A%20https%3A%2F%2Fbussolauniforte.vercel.app',
    )
  })
})
