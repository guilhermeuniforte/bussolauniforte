// Formatação padrão do sistema: português do Brasil, datas dd/mm/aaaa, valores em R$.

const FUSO = 'America/Sao_Paulo'

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const data = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: FUSO,
})
const dataHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: FUSO,
})

/** 1234.5 → "R$ 1.234,50" */
export function formatarMoeda(valor: number): string {
  // Intl usa espaço não separável depois de "R$"; trocamos por espaço comum para textos e testes.
  return moeda.format(valor).replace(/ /g, ' ')
}

/**
 * Date ou ISO → "02/12/2026" (horário de Brasília). Datas sem hora ("2026-12-02", como
 * nascimento) são só reordenadas: convertê-las com fuso faria voltar um dia.
 */
export function formatarData(valor: Date | string): string {
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [ano, mes, dia] = valor.split('-')
    return `${dia}/${mes}/${ano}`
  }
  return data.format(typeof valor === 'string' ? new Date(valor) : valor)
}

/** Date ou ISO → "02/12/2026 10:30" (horário de Brasília). */
export function formatarDataHora(valor: Date | string): string {
  return dataHora.format(typeof valor === 'string' ? new Date(valor) : valor).replace(',', '')
}
