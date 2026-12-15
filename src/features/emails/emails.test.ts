import { describe, expect, it } from 'vitest'
import {
  destinatariosReais,
  EMAIL_CENTRAL,
  esc,
  lembreteCentral,
  lembreteCompleto,
  periodoRenovacoes,
  renovacoesMensal,
  resumoDiario,
  resumoEquipe,
  ultimoDiaDoMes,
  type CompromissoEmail,
  type DadosResumo,
} from './modelos'

const reuniao: CompromissoEmail = {
  id: 'c1',
  titulo: 'Reunião com a Transportes Ágil',
  inicio: '2026-12-10T14:00:00-03:00',
  fim: '2026-12-10T15:00:00-03:00',
  dia_inteiro: false,
  privado: false,
  local: 'Escritório',
  link: null,
  descricao: 'Renovação da frota',
  cliente: 'Transportes Ágil',
  dono: 'Guilherme Gomes',
  participantes: ['Francisco Gomes'],
}
const particular = {
  ...reuniao,
  privado: true,
  titulo: 'Consulta médica',
  descricao: 'Dr. Fulano',
  cliente: null,
}

describe('lembrete da agenda', () => {
  it('dono e participantes recebem o compromisso completo, com a hora de São Paulo', () => {
    const m = lembreteCompleto(reuniao)
    expect(m.assunto).toBe('Lembrete: Reunião com a Transportes Ágil — 14:00')
    expect(m.html).toContain('Renovação da frota')
    expect(m.texto).toContain('Participantes: Francisco Gomes')
  })
  it('na central, tudo vai completo com o nome do dono; particular com a etiqueta (D172)', () => {
    const p = lembreteCentral(particular)
    expect(p.assunto).toMatch(/^\[Guilherme\] \(Particular\) Lembrete: /)
    expect(lembreteCentral(reuniao).assunto).toBe(
      '[Guilherme] Lembrete: Reunião com a Transportes Ágil — 14:00',
    )
  })
  it('escapa HTML do título', () => {
    expect(esc('<b>"x" & y</b>')).toBe('&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;')
    expect(lembreteCompleto({ ...reuniao, titulo: '<script>' }).html).not.toContain('<script>')
  })
})

const dados: DadosResumo = {
  data: '2026-12-10',
  vencemHoje: [
    {
      id: 'a1',
      cliente: 'Cliente A',
      ramo: 'Auto',
      seguradora: 'Porto',
      numero: '123',
      corretores: 'Francisco Gomes',
    },
  ],
  vencemAmanha: [],
  aniversarios: [{ id: 'k1', nome: 'Empresa X', tipo: 'pj', anos: 12, telefone: null }],
}

describe('resumo diário', () => {
  it('traz agenda, tarefas, apólices de hoje e amanhã e aniversários', () => {
    const m = resumoDiario(
      'Francisco Gomes',
      dados,
      [
        {
          id: 'c1',
          titulo: 'Visita',
          inicio: reuniao.inicio,
          dia_inteiro: false,
          privado: false,
          dono: 'Francisco Gomes',
        },
      ],
      [{ id: 't1', titulo: 'Ligar para cliente', hora: '09:30:00', cliente: 'Cliente A' }],
      2,
    )
    expect(m.assunto).toBe('Resumo do dia 10/12/2026 — Bússola')
    expect(m.texto).toContain('Bom dia, Francisco!')
    expect(m.texto).toContain('14:00 — Visita')
    expect(m.texto).toContain('09:30 — Ligar para cliente')
    expect(m.texto).toContain('Tarefas atrasadas: 2')
    expect(m.texto).toContain('APÓLICES QUE VENCEM HOJE (1)')
    expect(m.texto).toContain('APÓLICES QUE VENCEM AMANHÃ (0)')
    expect(m.texto).toContain('12 anos de fundação')
  })
  it('resumo da equipe mostra o particular com a etiqueta (D172)', () => {
    const m = resumoEquipe(dados, [
      {
        nome: 'Guilherme Gomes',
        compromissos: [
          {
            id: 'c2',
            titulo: 'Consulta médica',
            inicio: reuniao.inicio,
            dia_inteiro: false,
            privado: true,
            dono: 'Guilherme Gomes',
          },
        ],
        tarefas: 3,
      },
    ])
    expect(m.texto).toContain('14:00 — Consulta médica (particular)')
  })
})

describe('renovações do mês', () => {
  it('no último dia do mês, pega os 3 meses seguintes inteiros', () => {
    expect(ultimoDiaDoMes('2026-12-31')).toBe(true)
    expect(ultimoDiaDoMes('2026-12-30')).toBe(false)
    expect(ultimoDiaDoMes('2028-02-29')).toBe(true)
    expect(periodoRenovacoes('2026-12-31')).toEqual({ inicio: '2027-01-01', fim: '2027-03-31' })
    expect(periodoRenovacoes('2027-01-31')).toEqual({ inicio: '2027-02-01', fim: '2027-04-30' })
    expect(renovacoesMensal('2027-01-01', '2027-03-31', 42).assunto).toBe(
      'Renovações de 01/01/2027 a 31/03/2027 — Bússola',
    )
  })
})

describe('destinatários', () => {
  it('na produção vai para quem foi pedido; fora dela, só para a central', () => {
    expect(destinatariosReais(['A@x.com', 'a@x.com', 'b@y.com'], true)).toEqual([
      'a@x.com',
      'b@y.com',
    ])
    expect(destinatariosReais(['a@x.com'], false)).toEqual([EMAIL_CENTRAL])
  })
})

describe('relatório das apólices cadastradas pelo e-mail (Módulo 40)', () => {
  it('lista cliente, ramo, número, comissão e corretores', async () => {
    const { apolicesCadastradasEmail } = await import('./modelos')
    const m = apolicesCadastradasEmail([
      {
        id: 'a1',
        cliente: 'RONALDO ZANONI FILHO ME',
        ramo: 'RCTR-C',
        seguradora: 'ALLIANZ',
        numero: '517720268Q540007355',
        inicio: '2026-12-14',
        fim: '2027-12-14',
        percentualComissao: 25,
        percentualParceiro: 40,
        parceiro: 'Uniforte Seguros',
        corretores: 'Marco, Francisco',
        premioLiquido: null,
      },
    ])
    expect(m.assunto).toContain('1 apólice(s)')
    expect(m.texto).toContain('RONALDO ZANONI FILHO ME — RCTR-C 517720268Q540007355')
    expect(m.texto).toContain('comissão 25%')
    expect(m.texto).toContain('Uniforte Seguros 40%')
    expect(m.html).toContain('/apolices/a1')
  })
})
