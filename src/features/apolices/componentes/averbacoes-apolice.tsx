'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarRange, CheckCircle2, ExternalLink, Pencil, Plus, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import type { Averbacao } from '@/lib/supabase/database.types'
import { darBaixa, reabrirParcela } from '@/features/financeiro/acoes'
import { excluirParte, salvarParte } from '../acoes'
import { totaisFaturamento, type LinhaFaturamento, type SituacaoMes } from '../faturamento-apolice'
import { STATUS_AVERBACAO } from '../esquemas'
import { parcelaAberta } from '@/features/financeiro/esquemas'
import { BotaoExcluirParte } from './botao-excluir-parte'

const SITUACAO: Record<SituacaoMes, { texto: string; tom: TomStatus }> = {
  paga: { texto: 'Paga', tom: 'ok' },
  enviada: { texto: 'Enviada', tom: 'atencao' },
  pendente: { texto: 'Pendente', tom: 'erro' },
  sem_movimento: { texto: 'Sem movimento', tom: 'neutro' },
  cancelada: { texto: 'Cancelada', tom: 'neutro' },
}
const hojeBr = () =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const reais = (v: number | null | undefined) =>
  v === null || v === undefined || v === 0 ? '' : String(Math.round(v * 100))
const competenciaBr = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const mesSeguinte = () => {
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

function FormularioAverbacao({
  apoliceId,
  averbacao,
  percentualPadrao,
}: {
  apoliceId: string
  averbacao?: Averbacao
  percentualPadrao: number | null
}) {
  return (
    <DialogoFormulario
      acao={salvarParte.bind(null, 'averbacoes', apoliceId, averbacao?.id ?? null)}
      titulo={
        averbacao
          ? `Averbação ${competenciaBr(averbacao.competencia)}`
          : 'Nova averbação (fatura do mês)'
      }
      descricao="Os embarques averbados no mês (ATM ou similar) geram uma fatura/boleto. A comissão é sobre o prêmio líquido, sem o IOF."
      mensagemOk="Averbação salva."
      gatilho={
        averbacao ? (
          <Button size="sm" variant="fantasma" aria-label="Editar averbação">
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> Nova averbação
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo
              nome="competencia"
              rotulo="Competência (mm/aaaa)"
              inputMode="numeric"
              defaultValue={averbacao ? competenciaBr(averbacao.competencia) : mesSeguinte()}
              erro={e.campos?.competencia}
            />
            <Campo
              nome="qtd_embarques"
              rotulo="Embarques"
              inputMode="numeric"
              defaultValue={averbacao?.qtd_embarques?.toString() ?? ''}
            />
            <CampoMascara
              nome="importancia_segurada"
              rotulo="Importância segurada"
              mascara="moeda"
              valorInicial={reais(averbacao?.importancia_segurada)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoMascara
              nome="premio_liquido"
              rotulo="Prêmio líquido"
              mascara="moeda"
              valorInicial={reais(averbacao?.premio_liquido)}
              erro={e.campos?.premio_liquido}
            />
            <CampoMascara
              nome="iof"
              rotulo="IOF (7,38%)"
              mascara="moeda"
              valorInicial={reais(averbacao?.iof)}
            />
            <Campo
              nome="percentual_comissao"
              rotulo="Comissão (%)"
              inputMode="decimal"
              defaultValue={String(
                averbacao?.percentual_comissao ?? percentualPadrao ?? '',
              ).replace('.', ',')}
              erro={e.campos?.percentual_comissao}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoMascara
              nome="vencimento"
              rotulo="Vencimento do boleto"
              mascara="data"
              placeholder="dd/mm/aaaa"
              valorInicial={averbacao?.vencimento ? formatarData(averbacao.vencimento) : ''}
              erro={e.campos?.vencimento}
            />
            <CampoSelecao
              nome="status"
              rotulo="Situação"
              defaultValue={averbacao?.status ?? 'faturada'}
            >
              {Object.entries(STATUS_AVERBACAO).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </CampoSelecao>
          </div>
          <Campo
            nome="observacoes"
            rotulo="Observações"
            defaultValue={averbacao?.observacoes ?? ''}
          />
        </>
      )}
    </DialogoFormulario>
  )
}

/** Marca o boleto do mês como pago (com a data) ou desfaz. */
function Pagamento({ linha }: { linha: LinhaFaturamento<Averbacao> }) {
  const router = useRouter()
  const [ocupado, iniciar] = useTransition()
  const [data, setData] = useState(hojeBr)
  const [aberto, setAberto] = useState(false)
  const p = linha.parcela
  if (!p) return null
  const rodar = (f: () => Promise<{ erro?: string }>, ok: string) =>
    iniciar(async () => {
      const r = await f()
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(ok)
        setAberto(false)
        router.refresh()
      }
    })
  if (p.status === 'paga')
    return (
      <Button
        size="sm"
        variant="fantasma"
        disabled={ocupado}
        aria-label={`Desfazer pagamento de ${competenciaBr(linha.competencia)}`}
        onClick={() => rodar(() => reabrirParcela(p.id), 'Pagamento desfeito.')}
      >
        <RotateCcw aria-hidden />
      </Button>
    )
  if (!parcelaAberta(p.status)) return null
  return aberto ? (
    <span className="flex items-center gap-1">
      <Input
        aria-label="Data do pagamento"
        value={data}
        onChange={(e) => setData(e.target.value)}
        className="h-8 w-28"
        inputMode="numeric"
      />
      <Button
        size="sm"
        disabled={ocupado}
        onClick={() => rodar(() => darBaixa([p.id], data), 'Fatura marcada como paga.')}
      >
        OK
      </Button>
    </span>
  ) : (
    <Button size="sm" variant="secundario" disabled={ocupado} onClick={() => setAberto(true)}>
      <CheckCircle2 aria-hidden /> Paga
    </Button>
  )
}

/**
 * Aba "Faturamento" da apólice de transporte (Módulo 32): mês a mês, a fatura enviada pela
 * Uniforte, o boleto, a comissão sobre o prêmio líquido e o pagamento.
 */
export function FaturamentoApolice({
  apoliceId,
  linhas,
  percentualPadrao,
}: {
  apoliceId: string
  linhas: LinhaFaturamento<Averbacao>[]
  percentualPadrao: number | null
}) {
  const t = totaisFaturamento(linhas)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          A fatura vira <strong>Enviada</strong> sozinha quando a Central manda o e-mail. Marque{' '}
          <strong>Paga</strong> quando identificar o pagamento do boleto.
        </p>
        <FormularioAverbacao apoliceId={apoliceId} percentualPadrao={percentualPadrao} />
      </div>
      {linhas.length === 0 ? (
        <EstadoVazio
          icone={CalendarRange}
          titulo="Nenhuma fatura ainda"
          descricao="As faturas aparecem aqui mês a mês, a partir de junho/2026."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-muted-foreground text-xs">Boletos (com IOF)</p>
              <p className="text-lg font-semibold tabular-nums">{formatarMoeda(t.boletos)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-muted-foreground text-xs">Prêmio líquido</p>
              <p className="text-lg font-semibold tabular-nums">{formatarMoeda(t.premioLiquido)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-muted-foreground text-xs">Comissão</p>
              <p className="text-lg font-semibold tabular-nums">{formatarMoeda(t.comissao)}</p>
              <p className="text-muted-foreground text-xs tabular-nums">
                {formatarMoeda(t.comissaoPaga)} de faturas pagas
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-muted-foreground text-xs">Em aberto</p>
              <p className="text-lg font-semibold tabular-nums">
                {t.aPagar} a pagar · {t.pendentes} sem fatura
              </p>
            </Card>
          </div>
          <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
            {linhas.map((l) => {
              const s = SITUACAO[l.situacao]
              return (
                <li key={l.competencia} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{competenciaBr(l.competencia)}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[
                        l.fatura?.enviada_em
                          ? `enviada em ${formatarData(l.fatura.enviada_em.slice(0, 10))}`
                          : null,
                        l.vencimento ? `vence ${formatarData(l.vencimento)}` : null,
                        l.parcela?.data_pagamento
                          ? `paga em ${formatarData(l.parcela.data_pagamento)}`
                          : null,
                        l.fatura && !l.averbacao && l.situacao === 'enviada'
                          ? 'sem valor lido — lance o valor'
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  {l.valor !== null && (
                    <div className="text-right text-xs">
                      <p className="tabular-nums">boleto {formatarMoeda(l.valor)}</p>
                      {l.comissao !== null && (
                        <p className="text-muted-foreground tabular-nums">
                          comissão {formatarMoeda(l.comissao)}
                        </p>
                      )}
                    </div>
                  )}
                  {l.fatura?.divergencia && !l.fatura.divergencia_conferida_em && (
                    <Link
                      href="/faturamento?aba=divergencias"
                      title={`O normal desta apólice é ${formatarMoeda(Number(l.fatura.divergencia_referencia ?? 0))}`}
                    >
                      <Badge tom={l.fatura.divergencia === 'abaixo' ? 'erro' : 'atencao'}>
                        Fora do padrão ({l.fatura.divergencia === 'abaixo' ? 'abaixo' : 'acima'})
                      </Badge>
                    </Link>
                  )}
                  <Badge tom={s.tom}>{s.texto}</Badge>
                  <div className="flex items-center">
                    <Pagamento linha={l} />
                    {l.fatura?.email_link && (
                      <Button asChild size="sm" variant="fantasma">
                        <a
                          href={l.fatura.email_link}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Abrir e-mail da fatura ${competenciaBr(l.competencia)}`}
                        >
                          <ExternalLink aria-hidden />
                        </a>
                      </Button>
                    )}
                    {l.averbacao ? (
                      <>
                        <FormularioAverbacao
                          apoliceId={apoliceId}
                          averbacao={l.averbacao}
                          percentualPadrao={percentualPadrao}
                        />
                        <BotaoExcluirParte
                          nome={`lançamento ${competenciaBr(l.competencia)}`}
                          aoExcluir={() => excluirParte('averbacoes', apoliceId, l.averbacao!.id)}
                        />
                      </>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
