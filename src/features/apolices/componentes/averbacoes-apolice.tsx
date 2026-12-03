'use client'

import { CalendarRange, Pencil, Plus } from 'lucide-react'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import type { Averbacao } from '@/lib/supabase/database.types'
import { excluirParte, salvarParte } from '../acoes'
import { STATUS_AVERBACAO } from '../esquemas'
import { BotaoExcluirParte } from './botao-excluir-parte'

const TOM: Record<keyof typeof STATUS_AVERBACAO, TomStatus> = {
  aberta: 'neutro',
  faturada: 'atencao',
  paga: 'ok',
  cancelada: 'neutro',
}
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

export function AverbacoesApolice({
  apoliceId,
  averbacoes,
  percentualPadrao,
}: {
  apoliceId: string
  averbacoes: Averbacao[]
  percentualPadrao: number | null
}) {
  const validas = averbacoes.filter((a) => a.status !== 'cancelada')
  const soma = (k: 'premio_liquido' | 'premio_total' | 'comissao') =>
    validas.reduce((s, a) => s + Number(a[k]), 0)
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <FormularioAverbacao apoliceId={apoliceId} percentualPadrao={percentualPadrao} />
      </div>
      {averbacoes.length === 0 ? (
        <EstadoVazio
          icone={CalendarRange}
          titulo="Nenhuma averbação"
          descricao="Lance a fatura de cada mês: prêmio líquido, IOF e vencimento do boleto."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-muted-foreground text-xs">Prêmio líquido (soma)</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatarMoeda(soma('premio_liquido'))}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-muted-foreground text-xs">Boletos com IOF (soma)</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatarMoeda(soma('premio_total'))}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-muted-foreground text-xs">Comissão (soma)</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatarMoeda(soma('comissao'))}
              </p>
            </Card>
          </div>
          <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
            {averbacoes.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{competenciaBr(a.competencia)}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {[
                      a.qtd_embarques !== null ? `${a.qtd_embarques} embarque(s)` : null,
                      a.importancia_segurada !== null
                        ? `IS ${formatarMoeda(a.importancia_segurada)}`
                        : null,
                      a.vencimento ? `vence ${formatarData(a.vencimento)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="tabular-nums">boleto {formatarMoeda(a.premio_total)}</p>
                  <p className="text-muted-foreground tabular-nums">
                    comissão {formatarMoeda(a.comissao)}
                  </p>
                </div>
                <Badge tom={TOM[a.status as keyof typeof TOM] ?? 'neutro'}>
                  {STATUS_AVERBACAO[a.status as keyof typeof STATUS_AVERBACAO] ?? a.status}
                </Badge>
                <FormularioAverbacao
                  apoliceId={apoliceId}
                  averbacao={a}
                  percentualPadrao={percentualPadrao}
                />
                <BotaoExcluirParte
                  nome={`averbação ${competenciaBr(a.competencia)}`}
                  aoExcluir={() => excluirParte('averbacoes', apoliceId, a.id)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
