import { ValorReais } from '@/components/padroes/cartao-indicador'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData } from '@/lib/formatadores'

export type DocumentoSacApolice = {
  id: string
  tipo: string | null
  numero_endosso: string | null
  fatura: string | null
  inicio: string | null
  premio_liquido: number | null
  valor_comissao: number | null
  comissao_recebida: number | null
}
export type ComissaoSacApolice = {
  id: string
  deposito: string | null
  parcela: number | null
  endosso_fatura: string | null
  comissao_recebida: number | null
  percentual_repasse: number | null
  valor_liquido: number | null
  usuario: string | null
}

const data = (d: string | null) => (d ? formatarData(d) : '—')
const n = (v: number | null) => Number(v ?? 0)

/** Aba "SAC" da apólice: comissões por parcela e documentos (endossos, faturas) do SacWeb. */
export function SacApolice({
  comissoes,
  documentos,
  atualizadaEm,
}: {
  comissoes: ComissaoSacApolice[]
  documentos: DocumentoSacApolice[]
  atualizadaEm: string | null
}) {
  if (!comissoes.length && !documentos.length)
    return (
      <EstadoVazio
        titulo="Nada do SAC para esta apólice"
        descricao="As comissões e os documentos chegam pela atualização do SAC (Configurações → SAC)."
      />
    )
  const total = comissoes.reduce((s, k) => s + n(k.valor_liquido), 0)
  return (
    <div className="space-y-8">
      {atualizadaEm && (
        <p className="text-muted-foreground text-xs">
          Dados conferidos com o SAC em {formatarData(atualizadaEm)}.
        </p>
      )}
      <section className="space-y-2">
        <h3 className="font-semibold">
          Comissões recebidas · total líquido <ValorReais valor={total} />
        </h3>
        {comissoes.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhuma comissão.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Depósito</th>
                  <th className="p-2 text-right">Parcela</th>
                  <th className="p-2">Endosso/fatura</th>
                  <th className="p-2 text-right">Comissão recebida</th>
                  <th className="p-2 text-right">% repasse</th>
                  <th className="p-2 text-right">Líquido</th>
                  <th className="p-2">Corretor</th>
                </tr>
              </thead>
              <tbody>
                {comissoes.map((k) => (
                  <tr key={k.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">{data(k.deposito)}</td>
                    <td className="p-2 text-right tabular-nums">{k.parcela ?? '—'}</td>
                    <td className="p-2">{k.endosso_fatura || '—'}</td>
                    <td className="p-2 text-right">
                      <ValorReais valor={n(k.comissao_recebida)} />
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {n(k.percentual_repasse).toLocaleString('pt-BR')}%
                    </td>
                    <td className="p-2 text-right font-medium">
                      <ValorReais valor={n(k.valor_liquido)} />
                    </td>
                    <td className="p-2">{k.usuario ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="font-semibold">Documentos no SAC ({documentos.length})</h3>
        {documentos.length > 0 && (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Tipo</th>
                  <th className="p-2">Início</th>
                  <th className="p-2">Endosso / fatura</th>
                  <th className="p-2 text-right">Prêmio líquido</th>
                  <th className="p-2 text-right">Comissão</th>
                  <th className="p-2 text-right">Recebida</th>
                </tr>
              </thead>
              <tbody>
                {documentos.map((d) => (
                  <tr key={d.id} className="border-t">
                    <td className="p-2">{d.tipo ?? '—'}</td>
                    <td className="p-2 whitespace-nowrap">{data(d.inicio)}</td>
                    <td className="p-2">
                      {[d.numero_endosso?.replace(/^0+/, ''), d.fatura]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td className="p-2 text-right">
                      <ValorReais valor={n(d.premio_liquido)} />
                    </td>
                    <td className="p-2 text-right">
                      <ValorReais valor={n(d.valor_comissao)} />
                    </td>
                    <td className="p-2 text-right">
                      <ValorReais valor={n(d.comissao_recebida)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
