import { describe, expect, it } from 'vitest'
import { ehTema, SCRIPT_TEMA } from './tema'

describe('tema', () => {
  it('só aceita os três temas', () => {
    expect(ehTema('claro')).toBe(true)
    expect(ehTema('escuro')).toBe(true)
    expect(ehTema('automatico')).toBe(true)
    expect(ehTema('roxo')).toBe(false)
    expect(ehTema(undefined)).toBe(false)
  })

  it('o script anti-piscar aplica o escuro a partir do cookie', () => {
    document.cookie = 'bussola-tema=escuro'
    new Function(SCRIPT_TEMA)()
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    document.cookie = 'bussola-tema=claro'
    new Function(SCRIPT_TEMA)()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})
