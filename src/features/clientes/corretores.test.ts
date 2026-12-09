import { describe, expect, it } from 'vitest'
import { corretorSchema } from '@/features/cadastros/esquemas'
import { lerCorretoresDoForm } from './esquemas'

const a = '10000000-0000-4000-8000-0000000000a1'
const b = '10000000-0000-4000-8000-0000000000b1'

function form(campos: [string, string][]) {
  const f = new FormData()
  for (const [k, v] of campos) f.append(k, v)
  return f
}

describe('corretores do cliente no formulário', () => {
  it('sem a lista no formulário, não mexe nos vínculos', () => {
    expect(lerCorretoresDoForm(form([['nome', 'X']]))).toBeNull()
  })

  it('lista presente e nada marcado: tira todos', () => {
    expect(lerCorretoresDoForm(form([['corretores_presentes', '1']]))).toEqual([])
  })

  it('ignora repetidos e valores inválidos', () => {
    const r = lerCorretoresDoForm(
      form([
        ['corretores_presentes', '1'],
        ['corretores', a],
        ['corretores', 'nao-e-uuid'],
        ['corretores', b],
        ['corretores', a],
      ]),
    )
    expect(r).toEqual([a, b])
  })
})

describe('cadastro de corretor', () => {
  it('aceita corretor de fora só com o nome', () => {
    const r = corretorSchema.safeParse({ nome: 'Thiago Moreira', ativo: 'on' })
    expect(r.success).toBe(true)
    if (r.success)
      expect(r.data).toMatchObject({ nome: 'Thiago Moreira', email: null, ativo: true })
  })

  it('recusa nome curto e e-mail inválido', () => {
    const r = corretorSchema.safeParse({ nome: 'T', email: 'x@' })
    expect(r.success).toBe(false)
    if (!r.success) {
      const campos = r.error.issues.map((i) => i.path[0])
      expect(campos).toEqual(expect.arrayContaining(['nome', 'email']))
    }
  })
})
