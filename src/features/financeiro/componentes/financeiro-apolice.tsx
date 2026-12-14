'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatarMoeda } from '@/lib/formatadores'
import { regerarParcelas } from '../acoes'
import { DialogoEstorno } from './dialogo-estorno'
import { TabelaComissoes, type LinhaComissao } from './tabela-comissoes'
import { TabelaParcelas, type LinhaParcela } from './tabela-parcelas'
import { parcelaAberta } from '../esquemas'

function RegerarParcelas({ apoliceId, inicio }: { apoliceId: string; inicio: string }) {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [data, setData] = useState(inicio)
  const [ocupado, iniciar] = useTransition()
  if (!aberto)
    return (
      <Button variant="contorno" size="sm" onClick={() => setAberto(true)}>
        <RefreshCw aria-hidden /> Refazer parcelas
      </Button>
    )
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="primeiro-vencimento" className="text-muted-foreground text-xs">
        1º vencimento
      </label>
      <Input
        id="primeiro-vencimento"
        value={data}
        onChange={(e) => setData(e.target.value)}
        className="h-9 w-32"
        inputMode="numeric"
      />
      <Button
        size="sm"
        disabled={ocupado}
        onClick={() =>
          iniciar(async () => {
            const [d, m, a] = data.split('/')
            const iso = a && m && d ? `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : null
            const r = await regerarParcelas(apoliceId, iso)
            if (r.erro) toast.error(r.erro)
            else {
              toast.success('Parcelas refeitas pela quantidade da apólice.')
              setAberto(false)
              router.refresh()
            }
          })
        }
      >
        Refazer
      </Button>
      <Button size="sm" variant="fantasma" onClick={() => setAberto(false)}>
        Cancelar
      </Button>
    </div>
  )
}

export function FinanceiroApolice({
  apolice,
  parcelas,
  comissoes,
}: {
  apolice: { id: string; inicio: string; cancelada: boolean; hoje: string }
  parcelas: LinhaParcela[]
  comissoes: LinhaComissao[]
}) {
  const daApolice = parcelas.filter((p) => p.origem === 'apolice')
  const temEstorno = comissoes.some((c) => c.tipo === 'estorno' && c.origem === 'apolice')
  const totais = {
    aberto: parcelas.filter((p) => parcelaAberta(p.status)).reduce((s, p) => s + p.valor, 0),
    esperado: comissoes
      .filter((c) => c.status !== 'cancelada')
      .reduce((s, c) => s + c.valor_corretora, 0),
    recebido: comissoes.reduce((s, c) => s + (c.valor_recebido ?? 0), 0),
  }
  return (
    <div className="space-y-6">
      {apolice.cancelada && !temEstorno && (
        <Alert tom="atencao">
          Apólice cancelada sem estorno de comissão registrado. Use “Registrar estorno” para
          calcular e lançar.
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Parcelas em aberto (cliente)</p>
          <p className="text-xl font-semibold tabular-nums">{formatarMoeda(totais.aberto)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Comissão esperada (corretora)</p>
          <p className="text-xl font-semibold tabular-nums">{formatarMoeda(totais.esperado)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Comissão recebida</p>
          <p className="text-xl font-semibold tabular-nums">{formatarMoeda(totais.recebido)}</p>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Parcelas do cliente (prêmio)</h2>
          {!apolice.cancelada && daApolice.every((p) => p.status !== 'paga') && (
            <RegerarParcelas apoliceId={apolice.id} inicio={apolice.inicio} />
          )}
        </div>
        <TabelaParcelas
          linhas={parcelas}
          mostrarCliente={false}
          porPagina={12}
          nomeArquivo="parcelas-apolice"
        />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Comissões (receita da corretora)</h2>
          <DialogoEstorno apoliceId={apolice.id} dataInicial={apolice.hoje} />
        </div>
        <TabelaComissoes
          linhas={comissoes}
          mostrarCliente={false}
          porPagina={12}
          nomeArquivo="comissoes-apolice"
        />
      </section>
    </div>
  )
}
