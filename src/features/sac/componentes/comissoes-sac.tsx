import Link from 'next/link'
import { ValorReais } from '@/components/padroes/cartao-indicador'
import { EstadoVazio } from '@/components/padroes/estados'
import { FiltroCorretor } from '@/features/metas/componentes/filtro-corretor'
import { formatarData } from '@/lib/formatadores'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { cn } from '@/lib/utils'

type Linha = {
  id: string
  usuario_id: string
  segurado: string | null
  numero_apolice: string | null
  endosso_fatura: string | null
  seguradora: string | null
  produto: string | null
  deposito: string | null
  parcela: number | null
  comissao_recebida: number | null
  percentual_repasse: number | null
  repasse_devido: number | null
  valor_admin: number | null
  valor_liquido: number | null
  apolice_id: string | null
  cliente_id: string | null
}

const n = (v: number | null | undefined) => Number(v ?? 0)

/** Meses (aaaa-mm) dos últimos 24 meses, do mais recente ao mais antigo. */
function meses(hoje: string) {
  const [a, m] = hoje.split('-').map(Number) as [number, number]
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - i, 1))
    const valor = d.toISOString().slice(0, 7)
    const rotulo = new Intl.DateTimeFormat('pt-BR', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(d)
    return { valor, rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1) }
  })
}

/**
 * Comissões vindas do SAC no mês do depósito, com o total de cada um. `gestor` mostra as do
 * relatório de gestor (Francisco), que nunca se somam às de corretor.
 */
export async function ComissoesSac({
  gestor,
  mes,
  corretor,
  hoje,
}: {
  gestor: boolean
  mes: string | null
  corretor: string | null
  hoje: string
}) {
  const supabase = await criarClienteServidor()
  const lista = meses(hoje)
  const mesAtual = mes && lista.some((m) => m.valor === mes) ? mes : lista[0].valor
  const [a, m] = mesAtual.split('-').map(Number) as [number, number]
  const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10)
  const tabela = gestor ? 'sac_comissoes_gestor' : 'sac_comissoes'
  let q = supabase
    .from(tabela)
    .select(
      'id, usuario_id, segurado, numero_apolice, endosso_fatura, seguradora, produto, deposito, parcela, comissao_recebida, percentual_repasse, repasse_devido, valor_admin, valor_liquido, apolice_id, cliente_id',
    )
    .gte('deposito', `${mesAtual}-01`)
    .lte('deposito', fim)
    .order('deposito', { ascending: false })
    .order('segurado')
    .limit(2000)
  if (corretor) q = q.eq('usuario_id', corretor)
  const [{ data }, { data: perfis }] = await Promise.all([
    q,
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
  ])
  const linhas = (data ?? []) as Linha[]
  const nome = new Map((perfis ?? []).map((p) => [p.id, p.nome]))
  const totais = new Map<
    string,
    { liquido: number; repasse: number; recebida: number; qtd: number }
  >()
  for (const l of linhas) {
    const t = totais.get(l.usuario_id) ?? { liquido: 0, repasse: 0, recebida: 0, qtd: 0 }
    t.liquido += n(l.valor_liquido)
    t.repasse += n(l.repasse_devido)
    t.recebida += n(l.comissao_recebida)
    t.qtd += 1
    totais.set(l.usuario_id, t)
  }
  const base = gestor ? '/comissoes/gestor' : '/comissoes'
  const href = (valor: string) => {
    const s = new URLSearchParams()
    s.set('mes', valor)
    if (corretor) s.set('corretor', corretor)
    return `${base}?${s}`
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Tipo" className="flex gap-2">
          {[
            { href: '/comissoes', rotulo: 'Como corretor', ativo: !gestor },
            { href: '/comissoes/gestor', rotulo: 'Como gestor (Francisco)', ativo: gestor },
          ].map((t) => (
            <Link
              key={t.href}
              href={`${t.href}?mes=${mesAtual}`}
              aria-current={t.ativo ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-10 items-center rounded-full border px-4 text-sm',
                t.ativo
                  ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                  : 'border-border bg-card hover:bg-muted',
              )}
            >
              {t.rotulo}
            </Link>
          ))}
        </nav>
        {!gestor && <FiltroCorretor corretores={perfis ?? []} />}
      </div>
      <nav aria-label="Mês" className="flex flex-wrap gap-2">
        {lista.slice(0, 12).map((x) => (
          <Link
            key={x.valor}
            href={href(x.valor)}
            aria-current={x.valor === mesAtual ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-9 items-center rounded-full border px-3 text-xs',
              x.valor === mesAtual
                ? 'border-transparent bg-[var(--menu-ativo)] text-white'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {x.rotulo}
          </Link>
        ))}
      </nav>

      {linhas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma comissão neste mês"
          descricao="As comissões chegam pela atualização do SAC (Configurações → SAC)."
        />
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {[...totais.entries()].map(([id, t]) => (
              <div key={id} className="rounded-lg border p-4">
                <dt className="text-muted-foreground text-sm">{nome.get(id) ?? '—'}</dt>
                <dd className="text-2xl font-semibold">
                  <ValorReais valor={t.liquido} />
                </dd>
                <dd className="text-muted-foreground text-xs">
                  líquido · repasse <ValorReais valor={t.repasse} /> · {t.qtd} parcela(s)
                </dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Depósito</th>
                  <th className="p-2">Segurado</th>
                  <th className="p-2">Apólice</th>
                  <th className="p-2">Seguradora / produto</th>
                  <th className="p-2 text-right">Parcela</th>
                  <th className="p-2 text-right">Comissão recebida</th>
                  <th className="p-2 text-right">% repasse</th>
                  <th className="p-2 text-right">Líquido</th>
                  {!corretor && <th className="p-2">{gestor ? 'Gestor' : 'Corretor'}</th>}
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">
                      {l.deposito ? formatarData(l.deposito) : '—'}
                    </td>
                    <td className="p-2">
                      {l.cliente_id ? (
                        <Link className="hover:underline" href={`/clientes/${l.cliente_id}`}>
                          {l.segurado}
                        </Link>
                      ) : (
                        l.segurado
                      )}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {l.apolice_id ? (
                        <Link className="hover:underline" href={`/apolices/${l.apolice_id}`}>
                          {l.numero_apolice}
                        </Link>
                      ) : (
                        l.numero_apolice
                      )}
                      {l.endosso_fatura ? ` · ${l.endosso_fatura}` : ''}
                    </td>
                    <td className="text-muted-foreground p-2">
                      {l.seguradora} · {l.produto}
                    </td>
                    <td className="p-2 text-right tabular-nums">{l.parcela ?? '—'}</td>
                    <td className="p-2 text-right">
                      <ValorReais valor={n(l.comissao_recebida)} />
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {n(l.percentual_repasse).toLocaleString('pt-BR')}%
                    </td>
                    <td className="p-2 text-right font-medium">
                      <ValorReais valor={n(l.valor_liquido)} />
                    </td>
                    {!corretor && <td className="p-2">{nome.get(l.usuario_id) ?? '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {linhas.length >= 2000 && (
            <p className="text-muted-foreground text-xs">
              Mostrando as primeiras 2.000 linhas do mês.
            </p>
          )}
        </>
      )}
    </div>
  )
}
