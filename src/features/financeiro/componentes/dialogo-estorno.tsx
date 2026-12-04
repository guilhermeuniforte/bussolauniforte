'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { Campo } from '@/features/auth/componentes/campo'
import { MASCARAS } from '@/lib/br/mascaras'
import { formatarMoeda } from '@/lib/formatadores'
import { registrarEstorno, simularEstorno, type EstadoFinanceiro } from '../acoes'
import { METODOS_ESTORNO, type MetodoEstorno } from '../esquemas'

type Simulacao = {
  comissao_total: number
  estorno_bruto: number
  estorno_corretora: number
  comissoes_canceladas: number
  dias_restantes: number
  dias_vigencia: number
  parcelas_nao_pagas: number
  parcelas_total: number
}

function Formulario({
  apoliceId,
  dataInicial,
  aoSalvar,
}: {
  apoliceId: string
  dataInicial: string
  aoSalvar: () => void
}) {
  const [metodo, setMetodo] = useState<MetodoEstorno>('pro_rata')
  const [data, setData] = useState(dataInicial)
  const [valor, setValor] = useState('')
  const [sim, setSim] = useState<Simulacao | null>(null)
  const [erroSim, setErroSim] = useState<string | null>(null)
  const [, iniciar] = useTransition()
  const [estado, enviar, enviando] = useActionState<EstadoFinanceiro, FormData>(
    registrarEstorno,
    {},
  )

  useEffect(() => {
    if (estado.ok) {
      toast.success('Estorno registrado.')
      aoSalvar()
    }
  }, [estado, aoSalvar])

  useEffect(() => {
    if (data.replace(/\D/g, '').length !== 8) return
    const t = setTimeout(
      () =>
        iniciar(async () => {
          const r = await simularEstorno({ apolice_id: apoliceId, metodo, data, valor })
          if ('erro' in r && r.erro) {
            setErroSim(r.erro)
            setSim(null)
          } else if ('resultado' in r) {
            setErroSim(null)
            setSim(r.resultado as Simulacao)
          }
        }),
      300,
    )
    return () => clearTimeout(t)
  }, [apoliceId, metodo, data, valor])

  return (
    <form action={enviar} className="mt-5 space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      <input type="hidden" name="apolice_id" value={apoliceId} />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Como calcular</legend>
        {(Object.keys(METODOS_ESTORNO) as MetodoEstorno[]).map((m) => (
          <label
            key={m}
            className="border-border has-[:checked]:border-azul-violeta has-[:checked]:bg-muted rounded-campo flex cursor-pointer gap-3 border px-4 py-3 text-sm"
          >
            <input
              type="radio"
              name="metodo"
              value={m}
              checked={metodo === m}
              onChange={() => setMetodo(m)}
              className="mt-0.5 accent-[var(--menu-ativo)]"
            />
            <span>
              <span className="block font-medium">{METODOS_ESTORNO[m].rotulo}</span>
              <span className="text-muted-foreground block text-xs">
                {METODOS_ESTORNO[m].ajuda}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoMascara
          nome="data"
          rotulo="Data do cancelamento"
          mascara="data"
          valorInicial={dataInicial.replace(/\D/g, '')}
          onInput={(e) => setData(MASCARAS.data((e.target as HTMLInputElement).value))}
          erro={estado.campos?.data}
        />
        {metodo === 'valor' && (
          <Campo
            nome="valor"
            rotulo="Valor do estorno (comissão total)"
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            erro={estado.campos?.valor}
          />
        )}
      </div>
      {sim && (
        <div className="bg-muted rounded-campo space-y-1 px-4 py-3 text-sm" aria-live="polite">
          <p className="flex justify-between gap-2">
            <span>Estorno da comissão total</span>
            <strong className="tabular-nums">{formatarMoeda(-sim.estorno_bruto)}</strong>
          </p>
          <p className="text-muted-foreground flex justify-between gap-2">
            <span>Parte da corretora</span>
            <span className="tabular-nums">{formatarMoeda(-sim.estorno_corretora)}</span>
          </p>
          {sim.comissoes_canceladas > 0 && (
            <p className="text-muted-foreground flex justify-between gap-2">
              <span>Comissões previstas que serão canceladas</span>
              <span className="tabular-nums">{formatarMoeda(sim.comissoes_canceladas)}</span>
            </p>
          )}
          <p className="text-muted-foreground text-xs">
            Comissão da apólice: {formatarMoeda(sim.comissao_total)} · {sim.dias_restantes} de{' '}
            {sim.dias_vigencia} dias restantes · parcelas em aberto{' '}
            {formatarMoeda(sim.parcelas_nao_pagas)} de {formatarMoeda(sim.parcelas_total)}
          </p>
        </div>
      )}
      {erroSim && <p className="text-status-erro text-sm">{erroSim}</p>}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="cancelar_parcelas"
          defaultChecked
          className="size-5 accent-[var(--menu-ativo)]"
        />
        Cancelar as parcelas do cliente que ainda não foram pagas
      </label>
      <Campo nome="observacoes" rotulo="Observação (opcional)" />
      <div className="flex justify-end">
        <Button type="submit" variant="perigo" disabled={enviando}>
          {enviando ? 'Registrando…' : 'Registrar estorno'}
        </Button>
      </div>
    </form>
  )
}

/** Estorno da comissão no cancelamento: o sistema calcula, você escolhe o método e confirma. */
export function DialogoEstorno({
  apoliceId,
  dataInicial,
}: {
  apoliceId: string
  dataInicial: string
}) {
  const [aberto, setAberto] = useState(false)
  const router = useRouter()
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="contorno" size="sm">
          <Undo2 aria-hidden /> Registrar estorno
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>Estorno da comissão</DialogTitle>
        <DialogDescription className="mt-1">
          A regra varia conforme o seguro e a forma de pagamento: confira com o extrato antes de
          confirmar.
        </DialogDescription>
        {aberto && (
          <Formulario
            apoliceId={apoliceId}
            dataInicial={dataInicial}
            aoSalvar={() => {
              setAberto(false)
              router.refresh()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
