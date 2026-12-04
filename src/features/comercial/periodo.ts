/** Data ISO (aaaa-mm-dd) em America/Sao_Paulo. */
export function hojeSP(base = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(base)
}

export function diasAtras(dias: number, base = new Date()) {
  return hojeSP(new Date(base.getTime() - dias * 86_400_000))
}

export const PERIODOS = [
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: '90d', rotulo: 'Últimos 90 dias' },
  { valor: 'ano', rotulo: 'Este ano' },
  { valor: '12m', rotulo: 'Últimos 12 meses' },
] as const

/** Intervalo (aaaa-mm-dd) de um período, em America/Sao_Paulo. */
export function intervaloPeriodo(periodo: string | undefined, base = new Date()) {
  const hoje = hojeSP(base)
  const [a, m] = hoje.split('-')
  const menos = (dias: number) => diasAtras(dias, base)
  switch (periodo) {
    case '90d':
      return { inicio: menos(89), fim: hoje }
    case 'ano':
      return { inicio: `${a}-01-01`, fim: hoje }
    case '12m':
      return { inicio: menos(364), fim: hoje }
    default:
      return { inicio: `${a}-${m}-01`, fim: hoje }
  }
}
