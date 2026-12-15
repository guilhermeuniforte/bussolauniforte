import { describe, expect, it } from 'vitest'
import {
  unificarCompromissos,
  diasDaVisao,
  lerVisao,
  navegarVisao,
  tituloVisao,
  trocarMesAno,
  dataMuitoNoPassado,
  agruparTarefas,
  compromissoSchema,
  diasDaSemana,
  diasOcupados,
  grupoDaTarefa,
  intervaloCompromisso,
  partesSP,
  tarefaSchema,
} from './esquemas'

const U = '11111111-1111-4111-8111-111111111111'

describe('tarefa', () => {
  const base = {
    titulo: 'Ligar',
    responsavel_id: U,
    prioridade: 'normal',
    status: 'aberta',
    recorrencia: 'nenhuma',
  }
  it('aceita prazo dd/mm/aaaa e campos vazios', () => {
    expect(
      tarefaSchema.parse({ ...base, prazo: '10/12/2026', hora: '', cliente_id: '' }),
    ).toMatchObject({
      prazo: '2026-12-10',
      hora: null,
      cliente_id: null,
    })
  })
  it('repetir exige prazo; hora exige dia; data final depois do prazo', () => {
    expect(tarefaSchema.safeParse({ ...base, recorrencia: 'semanal' }).success).toBe(false)
    expect(tarefaSchema.safeParse({ ...base, hora: '09:00' }).success).toBe(false)
    expect(
      tarefaSchema.safeParse({
        ...base,
        recorrencia: 'mensal',
        prazo: '10/12/2026',
        recorrencia_ate: '01/12/2026',
      }).success,
    ).toBe(false)
  })
})

describe('data no passado', () => {
  it('avisa quando o compromisso novo começa mais de 30 dias atrás', () => {
    const agora = new Date('2026-12-07T23:00:00-03:00')
    expect(dataMuitoNoPassado('2026-01-09T00:00:00-03:00', agora)).toBe(true)
    expect(dataMuitoNoPassado('2026-11-20T09:00:00-03:00', agora)).toBe(false)
    expect(dataMuitoNoPassado('2027-01-09T00:00:00-03:00', agora)).toBe(false)
  })
})

describe('compromisso', () => {
  const base = {
    titulo: 'Reunião',
    tipo: 'reuniao',
    dono_id: U,
    data: '10/12/2026',
    participantes: '[]',
  }
  it('monta início e fim no fuso de Brasília; sem fim, dura 1 hora', () => {
    const d = compromissoSchema.parse({ ...base, hora_inicio: '14:00', hora_fim: '' })
    const { inicio, fim } = intervaloCompromisso(d)
    expect(inicio).toBe('2026-12-10T14:00:00-03:00')
    expect(new Date(fim).toISOString()).toBe('2026-12-10T18:00:00.000Z')
  })
  it('exige hora (ou dia inteiro) e fim depois do início', () => {
    expect(compromissoSchema.safeParse(base).success).toBe(false)
    expect(compromissoSchema.safeParse({ ...base, dia_inteiro: 'on' }).success).toBe(true)
    expect(
      compromissoSchema.safeParse({ ...base, hora_inicio: '15:00', hora_fim: '14:00' }).success,
    ).toBe(false)
  })
})

describe('datas', () => {
  it('semana começa na segunda', () => {
    expect(diasDaSemana('2026-12-06')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
  })
  it('converte para o horário de Brasília e lista os dias ocupados', () => {
    expect(partesSP('2026-12-11T01:30:00Z')).toEqual({ dia: '2026-12-10', hora: '22:30' })
    expect(diasOcupados('2026-12-10T12:00:00-03:00', '2026-12-12T10:00:00-03:00')).toEqual([
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ])
  })
  it('agrupa tarefas por prazo e ordena por hora e prioridade', () => {
    const hoje = '2026-12-06'
    expect(grupoDaTarefa({ prazo: '2026-12-01', status: 'aberta' }, hoje)).toBe('atrasadas')
    expect(grupoDaTarefa({ prazo: '2026-12-07', status: 'aberta' }, hoje)).toBe('amanha')
    expect(grupoDaTarefa({ prazo: null, status: 'aberta' }, hoje)).toBe('sem_prazo')
    expect(grupoDaTarefa({ prazo: '2026-12-01', status: 'concluida' }, hoje)).toBe('concluidas')
    const g = agruparTarefas(
      [
        { id: 'b', prazo: hoje, hora: null, status: 'aberta', prioridade: 'normal' },
        { id: 'a', prazo: hoje, hora: null, status: 'aberta', prioridade: 'urgente' },
        { id: 'c', prazo: hoje, hora: '08:00', status: 'aberta', prioridade: 'baixa' },
      ],
      hoje,
    )
    expect(g.get('hoje')!.map((t) => t.id)).toEqual(['c', 'a', 'b'])
  })
})

describe('visões da agenda', () => {
  it('lê visão e data da URL, com o padrão semana/hoje e o antigo ?semana=', () => {
    expect(lerVisao({}, '2026-12-09')).toEqual({ visao: 'semana', data: '2026-12-09' })
    expect(lerVisao({ visao: 'mes', data: '2027-01-15' }, '2026-12-09')).toEqual({
      visao: 'mes',
      data: '2027-01-15',
    })
    expect(lerVisao({ semana: '2026-11-02' }, '2026-12-09')).toEqual({
      visao: 'semana',
      data: '2026-11-02',
    })
    expect(lerVisao({ visao: 'x', data: 'lixo' }, '2026-12-09')).toEqual({
      visao: 'semana',
      data: '2026-12-09',
    })
  })
  it('monta os dias de cada visão', () => {
    expect(diasDaVisao('dia', '2026-12-09')).toEqual(['2026-12-09'])
    expect(diasDaVisao('semana', '2026-12-09')[0]).toBe('2026-12-07')
    const mes = diasDaVisao('mes', '2026-12-09')
    expect(mes[0]).toBe('2026-11-30') // segunda antes do dia 1º
    expect(mes.at(-1)).toBe('2027-01-03') // domingo depois do dia 31
    expect(mes.length % 7).toBe(0)
    expect(diasDaVisao('mes', '2027-02-10')).toHaveLength(28) // fevereiro de 2027 começa numa segunda
  })
  it('navega por dia, semana e mês (fim de mês ajustado)', () => {
    expect(navegarVisao('dia', '2026-12-31', 1)).toBe('2027-01-01')
    expect(navegarVisao('semana', '2026-12-09', -1)).toBe('2026-12-02')
    expect(navegarVisao('mes', '2027-01-31', 1)).toBe('2027-02-28')
    expect(navegarVisao('mes', '2027-01-15', -1)).toBe('2026-12-15')
    expect(trocarMesAno('2028-02-29', 2027, 2)).toBe('2027-02-28')
  })
  it('dá o título do período', () => {
    expect(tituloVisao('dia', '2026-12-09')).toBe('09/12/2026')
    expect(tituloVisao('semana', '2026-12-09')).toBe('07/12 a 13/12/2026')
    expect(tituloVisao('mes', '2026-12-09')).toBe('Dezembro de 2026')
  })
})

describe('compromissos iguais (Módulo 29B)', () => {
  const base = {
    titulo: 'DNAz – Programa de Sucessão Allianz',
    inicio: '2026-12-10T12:00:00+00:00',
    fim: '2026-12-10T14:00:00+00:00',
    dia_inteiro: false,
    privado: false,
    cancelado: false,
    compromisso_participantes: [] as { usuario_id: string }[],
  }
  it('o mesmo evento de duas agendas aparece uma vez, com as duas pessoas', () => {
    const r = unificarCompromissos(
      [
        { ...base, id: 'a', dono_id: 'guilherme' },
        { ...base, id: 'b', dono_id: 'marco', titulo: 'DNAZ - Programa de Sucessão  Allianz' },
      ],
      'marco',
    )
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ id: 'b', pessoas: ['guilherme', 'marco'] })
  })
  it('particulares iguais se juntam entre si (D172)', () => {
    const r = unificarCompromissos(
      [
        { ...base, id: 'p1', dono_id: 'g', privado: true },
        { ...base, id: 'p2', dono_id: 'm', privado: true },
      ],
      'm',
    )
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ id: 'p2', pessoas: ['g', 'm'] })
  })
  it('horário diferente, particular ou só um cancelado: não junta errado', () => {
    const r = unificarCompromissos(
      [
        { ...base, id: 'a', dono_id: 'g' },
        { ...base, id: 'b', dono_id: 'm', fim: '2026-12-10T15:00:00+00:00' },
        { ...base, id: 'c', dono_id: 'f', privado: true },
      ],
      'g',
    )
    expect(r.map((x) => x.id).sort()).toEqual(['a', 'b', 'c'])
    const c = unificarCompromissos(
      [
        { ...base, id: 'a', dono_id: 'g', cancelado: true },
        { ...base, id: 'b', dono_id: 'm' },
      ],
      'g',
    )
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ id: 'b', cancelado: false, pessoas: ['g', 'm'] })
  })
})
