import { describe, expect, it } from 'vitest'
import {
  deveUsarIA,
  acharData,
  acharHora,
  acharPeriodo,
  aplicarAtalho,
  interpretar,
  normalizar,
} from './interpretar'

// 07/12/2026 é uma segunda-feira.
const HOJE = '2026-12-07'
const i = (frase: string) => interpretar(frase, HOJE)

describe('datas e horas', () => {
  it('entende dias relativos, da semana e datas', () => {
    expect(acharData('amanha', HOJE)?.valor).toBe('2026-12-08')
    expect(acharData('depois de amanha', HOJE)?.valor).toBe('2026-12-09')
    expect(acharData('sexta', HOJE)?.valor).toBe('2026-12-11')
    expect(acharData('na segunda-feira', HOJE)?.valor).toBe('2026-12-14')
    expect(acharData('sexta que vem', HOJE)?.valor).toBe('2026-12-18')
    expect(acharData('dia 20', HOJE)?.valor).toBe('2026-12-20')
    expect(acharData('dia 3', HOJE)?.valor).toBe('2027-01-03')
    expect(acharData('15/01', HOJE)?.valor).toBe('2027-01-15')
    expect(acharData('10 de janeiro', HOJE)?.valor).toBe('2027-01-10')
    expect(acharData('em 5 dias', HOJE)?.valor).toBe('2026-12-12')
  })
  it('entende horas', () => {
    expect(acharHora('as 14h')?.valor).toBe('14:00')
    expect(acharHora('14:30')?.valor).toBe('14:30')
    expect(acharHora('9h15')?.valor).toBe('09:15')
    expect(acharHora('as 3 da tarde')?.valor).toBe('15:00')
    expect(acharHora('ligar para o joao')).toBeNull()
  })
  it('entende períodos de consulta', () => {
    expect(acharPeriodo('esta semana', HOJE, 'hoje')).toMatchObject({ de: HOJE, ate: '2026-12-13' })
    expect(acharPeriodo('proxima semana', HOJE, 'hoje')).toMatchObject({
      de: '2026-12-14',
      ate: '2026-12-20',
    })
    expect(acharPeriodo('este mes', HOJE, 'hoje')).toMatchObject({ ate: '2026-12-31' })
    expect(acharPeriodo('proximos 15 dias', HOJE, 'hoje')).toMatchObject({ ate: '2026-12-22' })
    expect(acharPeriodo('', HOJE, '30dias')).toMatchObject({ ate: '2027-01-06' })
  })
})

describe('interpretar', () => {
  it('consultas', () => {
    expect(i('Renovações desta semana')).toMatchObject({
      tipo: 'renovacoes',
      periodo: { ate: '2026-12-13' },
    })
    expect(i('quais apólices vencem este mês?')).toMatchObject({ tipo: 'renovacoes' })
    expect(i('parcelas atrasadas')).toEqual({ tipo: 'parcelas_atrasadas' })
    expect(i('minhas tarefas de hoje')).toEqual({ tipo: 'tarefas', filtro: 'hoje' })
    expect(i('tarefas atrasadas')).toEqual({ tipo: 'tarefas', filtro: 'atrasadas' })
    expect(i('agenda de amanhã')).toMatchObject({ tipo: 'agenda', periodo: { de: '2026-12-08' } })
    expect(i('sinistros em andamento')).toEqual({ tipo: 'sinistros' })
    expect(i('como está o funil')).toEqual({ tipo: 'oportunidades' })
    expect(i('quanto vou receber de comissão')).toEqual({ tipo: 'comissao_mes' })
    expect(i('Como estão minhas metas?')).toEqual({ tipo: 'metas' })
    expect(i('Bom dia!')).toEqual({ tipo: 'resumo' })
    expect(i('ajuda')).toEqual({ tipo: 'ajuda' })
  })
  it('buscas mantêm acentos e maiúsculas do termo', () => {
    expect(i('buscar cliente José Antônio')).toEqual({
      tipo: 'buscar_cliente',
      termo: 'José Antônio',
    })
    expect(i('cliente Transportes São João')).toEqual({
      tipo: 'buscar_cliente',
      termo: 'Transportes São João',
    })
    expect(i('apólice 123456')).toEqual({ tipo: 'buscar_apolice', termo: '123456' })
    expect(i('procurar placa ABC1D23')).toEqual({ tipo: 'buscar_apolice', termo: 'ABC1D23' })
    expect(i('123.456.789-09')).toMatchObject({ tipo: 'buscar_cliente' })
  })
  it('criar tarefa com data e hora, tirando-as do título', () => {
    expect(i('Criar tarefa ligar para o João amanhã às 10h')).toEqual({
      tipo: 'criar_tarefa',
      titulo: 'Ligar para o João',
      prazo: '2026-12-08',
      hora: '10:00',
    })
    expect(i('me lembre de enviar a proposta da Frota Ágil sexta')).toEqual({
      tipo: 'criar_tarefa',
      titulo: 'Enviar a proposta da Frota Ágil',
      prazo: '2026-12-11',
      hora: null,
    })
    expect(i('nova tarefa: conferir extrato')).toMatchObject({
      titulo: 'Conferir extrato',
      prazo: null,
    })
  })
  it('marcar compromisso', () => {
    expect(i('Marcar reunião com a Uniforte sexta às 15h')).toEqual({
      tipo: 'criar_compromisso',
      titulo: 'Reunião com a Uniforte',
      tipoCompromisso: 'reuniao',
      data: '2026-12-11',
      hora: '15:00',
    })
    expect(i('agendar visita na Transportadora Rápida dia 20 às 9h30')).toMatchObject({
      titulo: 'Visita na Transportadora Rápida',
      tipoCompromisso: 'visita',
      data: '2026-12-20',
      hora: '09:30',
    })
  })
  it('navegação', () => {
    expect(i('abrir financeiro')).toEqual({
      tipo: 'navegar',
      href: '/financeiro',
      rotulo: 'Financeiro',
    })
    expect(i('novo cliente')).toEqual({
      tipo: 'navegar',
      href: '/clientes/novo',
      rotulo: 'Novo cliente',
    })
    expect(i('ir para o modo tv')).toMatchObject({ href: '/tv' })
    expect(i('clientes')).toMatchObject({ tipo: 'navegar', href: '/clientes' })
  })
  it('frase sem sentido fica como desconhecida', () => {
    expect(i('xyz qwe')).toEqual({ tipo: 'desconhecido', frase: 'xyz qwe' })
  })
})

describe('atalhos', () => {
  it('troca a frase ensinada pelo comando', () => {
    const atalhos = [
      { id: '1', frase_normalizada: normalizar('Minha manhã'), comando: 'agenda de hoje' },
    ]
    expect(aplicarAtalho('minha MANHÃ!', atalhos)).toMatchObject({ frase: 'agenda de hoje' })
    expect(aplicarAtalho('outra coisa', atalhos).atalho).toBeNull()
  })
})

describe('roteamento regras × IA (Módulo 15.2)', () => {
  const ia = (f: string) => deveUsarIA(f, interpretar(f, '2026-12-11'))
  it('pergunta sobre algo específico vai para a IA', () => {
    expect(ia('me fale o que você sabe sobre o sinistro da TRG')).toBe(true)
    expect(ia('quais apólices da Allianz vencem em janeiro?')).toBe(true)
    expect(ia('como está a renovação da Rammer')).toBe(true)
    expect(ia('xpto qualquer coisa')).toBe(true)
  })
  it('comando curto e direto fica nas regras (sem custo)', () => {
    expect(ia('sinistros abertos')).toBe(false)
    expect(ia('renovações do mês')).toBe(false)
    expect(ia('minhas tarefas de hoje')).toBe(false)
    expect(ia('criar tarefa ligar para o cliente amanhã às 10h')).toBe(false)
    expect(ia('ajuda')).toBe(false)
  })
})

describe('documentos da apólice (Módulo 48)', () => {
  it('pedido de arquivo vira intenção documento, sem IA', () => {
    const r = i('Me envia a apólice do seguro auto do Marcos Afonso')
    expect(r).toMatchObject({ tipo: 'documento', pedido: { documento: 'apolice', ramo: 'auto' } })
    expect(deveUsarIA('Me envia a apólice do seguro auto do Marcos Afonso', r)).toBe(false)
    expect(i('manda o boleto da TRG')).toMatchObject({ tipo: 'documento' })
    expect(i('mostrar a apólice do carro da Tabitha')).toMatchObject({ tipo: 'documento' })
  })
  it('não atrapalha os outros comandos', () => {
    expect(i('Apólice 123456')).toMatchObject({ tipo: 'buscar_apolice' })
    expect(i('criar tarefa enviar a apólice do Marcos amanhã')).toMatchObject({
      tipo: 'criar_tarefa',
    })
    expect(i('renovações desta semana')).toMatchObject({ tipo: 'renovacoes' })
    expect(i('Qual o 0800 da Porto?')).toMatchObject({ tipo: 'telefones' })
  })
})
