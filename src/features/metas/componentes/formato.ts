import { formatarMoeda } from '@/lib/formatadores'
import { INDICADORES, type Indicador } from '../esquemas'

export const infoIndicador = (i: string) => INDICADORES[i as Indicador] ?? INDICADORES.manual
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
export const formatarNumero = (v: number) => numero.format(v)

/** Valor de uma meta no formato do indicador (R$ ou quantidade). */
export const formatarValorMeta = (indicador: string, v: number) =>
  infoIndicador(indicador).formato === 'moeda' ? formatarMoeda(v) : numero.format(v)
