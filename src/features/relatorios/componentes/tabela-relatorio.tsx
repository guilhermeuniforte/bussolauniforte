'use client'

import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarMoeda } from '@/lib/formatadores'
import {
  AGRUPAMENTOS,
  BASES,
  gerarCsv,
  totais,
  type Agrupamento,
  type Base,
  type LinhaRelatorio,
} from '../opcoes'

export function TabelaRelatorio({
  base,
  agrupar,
  linhas,
  nomeArquivo,
}: {
  base: Base
  agrupar: Agrupamento
  linhas: LinhaRelatorio[]
  nomeArquivo: string
}) {
  const b = BASES[base]
  if (!linhas.length)
    return (
      <EstadoVazio
        titulo="Nada no período"
        descricao="Mude o período ou os filtros para ver os números."
      />
    )
  const t = totais(linhas)
  const maior = Math.max(...linhas.map((l) => Math.abs(Number(l.valor_a))), 1)
  function baixar() {
    const blob = new Blob([gerarCsv(base, agrupar, linhas)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = nomeArquivo
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between gap-2 px-5 py-3">
        <p className="text-muted-foreground text-sm">{b.descricao}</p>
        <Button size="sm" variant="contorno" onClick={baixar}>
          <Download aria-hidden /> Baixar planilha
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-muted-foreground text-left">
            <tr>
              <th className="px-5 py-2 font-medium">{AGRUPAMENTOS[agrupar]}</th>
              <th className="px-3 py-2 text-right font-medium">{b.quantidade}</th>
              <th className="px-3 py-2 text-right font-medium">{b.colunaA}</th>
              <th className="px-5 py-2 text-right font-medium">{b.colunaB}</th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {linhas.map((l) => (
              <tr key={l.chave}>
                <td className="px-5 py-2">
                  <div>{l.rotulo ?? '—'}</div>
                  <div
                    className="bg-muted mt-1 h-1.5 max-w-xs overflow-hidden rounded-full"
                    aria-hidden
                  >
                    <div
                      className="h-full rounded-full bg-[var(--menu-ativo)]"
                      style={{ width: `${(Math.abs(Number(l.valor_a)) / maior) * 100}%` }}
                    />
                  </div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{l.quantidade}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatarMoeda(Number(l.valor_a))}
                </td>
                <td className="px-5 py-2 text-right tabular-nums">
                  {formatarMoeda(Number(l.valor_b))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-border border-t font-semibold">
            <tr>
              <td className="px-5 py-2">Total</td>
              <td className="px-3 py-2 text-right tabular-nums">{t.quantidade}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatarMoeda(t.valor_a)}</td>
              <td className="px-5 py-2 text-right tabular-nums">{formatarMoeda(t.valor_b)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  )
}
