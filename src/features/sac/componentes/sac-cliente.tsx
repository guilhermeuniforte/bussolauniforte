import Link from 'next/link'
import { ValorReais } from '@/components/padroes/cartao-indicador'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarData } from '@/lib/formatadores'

export type CotacaoSac = {
  id: string
  cadastro: string | null
  produto: string | null
  seguradora: string | null
  situacao: string | null
  motivo_nao_fecha: string | null
  item_segurado: string | null
  premio_liquido: number | null
  corretores: string[]
}
export type PropostaSac = {
  id: string
  cadastro: string | null
  produto: string | null
  numero_proposta: string | null
  numero_cia: string | null
  premio_liquido: number | null
  corretores: string[]
}
export type ComissaoSacCliente = {
  id: string
  deposito: string | null
  numero_apolice: string | null
  apolice_id: string | null
  parcela: number | null
  valor_liquido: number | null
  usuario: string | null
}

const data = (d: string | null) => (d ? formatarData(d) : '—')

/** Aba "SAC" da ficha do cliente: cotações, propostas e comissões vindas do SacWeb. */
export function SacCliente({
  cotacoes,
  propostas,
  comissoes,
}: {
  cotacoes: CotacaoSac[]
  propostas: PropostaSac[]
  comissoes: ComissaoSacCliente[]
}) {
  if (!cotacoes.length && !propostas.length && !comissoes.length)
    return (
      <EstadoVazio
        titulo="Nada do SAC para este cliente"
        descricao="Cotações, propostas e comissões aparecem aqui depois da atualização do SAC."
      />
    )
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h3 className="font-semibold">Cotações ({cotacoes.length})</h3>
        {cotacoes.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhuma cotação.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Cadastro</th>
                  <th className="p-2">Produto</th>
                  <th className="p-2">Seguradora</th>
                  <th className="p-2">Situação</th>
                  <th className="p-2 text-right">Prêmio líquido</th>
                  <th className="p-2">Corretor</th>
                </tr>
              </thead>
              <tbody>
                {cotacoes.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">{data(c.cadastro)}</td>
                    <td className="p-2">
                      {c.produto}
                      {c.item_segurado && (
                        <span className="text-muted-foreground block text-xs">
                          {c.item_segurado}
                        </span>
                      )}
                    </td>
                    <td className="p-2">{c.seguradora ?? '—'}</td>
                    <td className="p-2">
                      {c.situacao ?? '—'}
                      {c.motivo_nao_fecha && (
                        <span className="text-muted-foreground block text-xs">
                          {c.motivo_nao_fecha}
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {c.premio_liquido ? <ValorReais valor={c.premio_liquido} /> : '—'}
                    </td>
                    <td className="p-2">{c.corretores.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Propostas ({propostas.length})</h3>
        {propostas.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhuma proposta.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Cadastro</th>
                  <th className="p-2">Produto</th>
                  <th className="p-2">Proposta</th>
                  <th className="p-2 text-right">Prêmio líquido</th>
                  <th className="p-2">Corretor</th>
                </tr>
              </thead>
              <tbody>
                {propostas.map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">{data(p.cadastro)}</td>
                    <td className="p-2">{p.produto}</td>
                    <td className="p-2">
                      {[p.numero_proposta, p.numero_cia].filter(Boolean).join(' · ')}
                    </td>
                    <td className="p-2 text-right">
                      {p.premio_liquido ? <ValorReais valor={p.premio_liquido} /> : '—'}
                    </td>
                    <td className="p-2">{p.corretores.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Comissões recebidas (últimas {comissoes.length})</h3>
        {comissoes.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhuma comissão.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Depósito</th>
                  <th className="p-2">Apólice</th>
                  <th className="p-2 text-right">Parcela</th>
                  <th className="p-2 text-right">Líquido</th>
                  <th className="p-2">Corretor</th>
                </tr>
              </thead>
              <tbody>
                {comissoes.map((k) => (
                  <tr key={k.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">{data(k.deposito)}</td>
                    <td className="p-2">
                      {k.apolice_id ? (
                        <Link className="hover:underline" href={`/apolices/${k.apolice_id}`}>
                          {k.numero_apolice}
                        </Link>
                      ) : (
                        k.numero_apolice
                      )}
                    </td>
                    <td className="p-2 text-right tabular-nums">{k.parcela ?? '—'}</td>
                    <td className="p-2 text-right">
                      <ValorReais valor={Number(k.valor_liquido ?? 0)} />
                    </td>
                    <td className="p-2">{k.usuario ?? '—'}</td>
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
