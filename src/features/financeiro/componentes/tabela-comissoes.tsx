'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { HandCoins, Pencil, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { ajustarComissao, limparRecebimento, registrarRecebimento } from '../acoes'
import { STATUS_COMISSAO, TOM_COMISSAO, type StatusComissao } from '../esquemas'

export type LinhaComissao = {
  id: string
  apolice_id: string
  cliente_id: string
  cliente_nome: string
  numero_apolice: string | null
  seguradora: string
  ramo: string
  origem: string
  origem_descricao: string
  tipo: string
  numero: number
  competencia: string
  valor_base: number
  percentual: number | null
  valor_bruto: number
  percentual_parceiro: number
  valor_parceiro: number
  valor_corretora: number
  recebimento: string
  status: string
  valor_recebido: number | null
  data_recebimento: string | null
  diferenca: number | null
  ajuste_manual: boolean
  metodo_estorno: string | null
  observacoes: string | null
  corretores: { id: string; nome: string; percentual: number; valor: number }[]
}

export const competenciaTexto = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const hojeDigitos = () =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })
    .format(new Date())
    .replace(/\D/g, '')
const moedaTexto = (v: number) =>
  `${v < 0 ? '-' : ''}${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(Math.abs(v))}`

function Acoes({ c }: { c: LinhaComissao }) {
  const router = useRouter()
  const [ocupado, iniciar] = useTransition()
  if (c.status === 'cancelada') return null
  const recebida = c.valor_recebido !== null
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {!recebida ? (
        <DialogoFormulario
          titulo="Registrar recebimento"
          descricao={`${c.cliente_nome} · ${c.origem_descricao} · esperado ${formatarMoeda(c.valor_corretora)}`}
          mensagemOk="Recebimento registrado."
          acao={async (e, f) => {
            const r = await registrarRecebimento(e, f)
            if (r.ok) router.refresh()
            return r
          }}
          gatilho={
            <Button
              size="sm"
              variant="fantasma"
              aria-label={`Registrar recebimento de ${c.cliente_nome}`}
            >
              <HandCoins aria-hidden /> Recebida
            </Button>
          }
        >
          {(e) => (
            <>
              <input type="hidden" name="id" value={c.id} />
              <Campo
                nome="valor_recebido"
                rotulo="Valor recebido pela corretora (R$)"
                defaultValue={moedaTexto(c.valor_corretora)}
                inputMode="decimal"
                erro={e.campos?.valor_recebido}
              />
              <CampoMascara
                nome="data_recebimento"
                rotulo="Data"
                mascara="data"
                valorInicial={hojeDigitos()}
                erro={e.campos?.data_recebimento}
              />
              <p className="text-muted-foreground text-xs">
                Estorno: informe o valor negativo (ex.: -30,00). Diferença de até R$ 0,05 conta como
                igual.
              </p>
            </>
          )}
        </DialogoFormulario>
      ) : (
        <Button
          size="sm"
          variant="fantasma"
          disabled={ocupado}
          aria-label={`Desfazer recebimento de ${c.cliente_nome}`}
          onClick={() =>
            iniciar(async () => {
              const r = await limparRecebimento(c.id)
              if (r.erro) toast.error(r.erro)
              else {
                toast.success('Recebimento desfeito.')
                router.refresh()
              }
            })
          }
        >
          <Undo2 aria-hidden />
        </Button>
      )}
      <DialogoFormulario
        titulo="Ajustar comissão"
        descricao="O ajuste fica registrado no histórico e não é recalculado pelo sistema depois."
        mensagemOk="Comissão ajustada."
        acao={async (e, f) => {
          const r = await ajustarComissao(e, f)
          if (r.ok) router.refresh()
          return r
        }}
        gatilho={
          <Button size="sm" variant="fantasma" aria-label={`Ajustar comissão de ${c.cliente_nome}`}>
            <Pencil aria-hidden />
          </Button>
        }
      >
        {(e) => (
          <>
            <input type="hidden" name="id" value={c.id} />
            <Campo
              nome="valor_bruto"
              rotulo="Comissão total (bruta) em R$"
              defaultValue={moedaTexto(c.valor_bruto)}
              inputMode="decimal"
              erro={e.campos?.valor_bruto}
            />
            <Campo
              nome="percentual_parceiro"
              rotulo="Parte do parceiro (% da comissão)"
              defaultValue={String(c.percentual_parceiro).replace('.', ',')}
              inputMode="decimal"
              erro={e.campos?.percentual_parceiro}
            />
            <Campo
              nome="observacoes"
              rotulo="Motivo do ajuste"
              defaultValue={c.observacoes ?? ''}
              erro={e.campos?.observacoes}
            />
          </>
        )}
      </DialogoFormulario>
    </div>
  )
}

export function TabelaComissoes({
  linhas,
  mostrarCliente = true,
  nomeArquivo = 'comissoes',
  porPagina = 25,
}: {
  linhas: LinhaComissao[]
  mostrarCliente?: boolean
  nomeArquivo?: string
  porPagina?: number
}) {
  const colunas: ColunaTabela<LinhaComissao>[] = [
    {
      chave: 'competencia',
      titulo: 'Competência',
      valor: (c) => c.competencia,
      texto: (c) => competenciaTexto(c.competencia),
      ordenavel: true,
    },
    ...(mostrarCliente
      ? [
          {
            chave: 'cliente',
            titulo: 'Cliente / apólice',
            valor: (c: LinhaComissao) => c.cliente_nome,
            texto: (c: LinhaComissao) =>
              `${c.cliente_nome} · ${c.numero_apolice ?? 's/ nº'} · ${c.seguradora}`,
            ordenavel: true,
            celula: (c: LinhaComissao) => (
              <Link href={`/apolices/${c.apolice_id}`} className="hover:underline">
                <span className="block font-medium">{c.cliente_nome}</span>
                <span className="text-muted-foreground block text-xs">
                  {c.ramo} · {c.seguradora} · {c.numero_apolice ?? 's/ nº'}
                </span>
              </Link>
            ),
          } satisfies ColunaTabela<LinhaComissao>,
        ]
      : []),
    {
      chave: 'origem',
      titulo: 'Origem',
      valor: (c) => c.origem_descricao,
      celula: (c) => (
        <span>
          {c.origem_descricao}
          <span className="text-muted-foreground block text-xs">
            {c.recebimento === 'via_uniforte' ? 'Via Uniforte' : 'Direto da seguradora'}
            {c.ajuste_manual ? ' · ajustada' : ''}
          </span>
        </span>
      ),
    },
    {
      chave: 'bruta',
      titulo: 'Comissão total',
      valor: (c) => c.valor_bruto,
      texto: (c) => formatarMoeda(c.valor_bruto),
      alinhar: 'direita',
      ordenavel: true,
    },
    {
      chave: 'parceiro',
      titulo: 'Uniforte',
      valor: (c) => c.valor_parceiro,
      texto: (c) => formatarMoeda(c.valor_parceiro),
      alinhar: 'direita',
    },
    {
      chave: 'corretora',
      titulo: 'Corretora (esperado)',
      valor: (c) => c.valor_corretora,
      texto: (c) => formatarMoeda(c.valor_corretora),
      alinhar: 'direita',
      ordenavel: true,
      celula: (c) => (
        <span>
          <span className="font-medium">{formatarMoeda(c.valor_corretora)}</span>
          {c.corretores.length > 0 && (
            <span className="text-muted-foreground block text-xs">
              {c.corretores
                .map((p) => `${p.nome.split(' ')[0]} ${formatarMoeda(p.valor)}`)
                .join(' · ')}
            </span>
          )}
        </span>
      ),
    },
    {
      chave: 'recebido',
      titulo: 'Recebido',
      valor: (c) => c.valor_recebido ?? '',
      texto: (c) => (c.valor_recebido === null ? '' : formatarMoeda(c.valor_recebido)),
      alinhar: 'direita',
      celula: (c) =>
        c.valor_recebido === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span>
            {formatarMoeda(c.valor_recebido)}
            {c.data_recebimento && (
              <span className="text-muted-foreground block text-xs">
                {formatarData(c.data_recebimento)}
              </span>
            )}
            {c.diferenca !== null && Math.abs(c.diferenca) > 0.05 && (
              <span className="text-status-atencao block text-xs">
                diferença {formatarMoeda(c.diferenca)}
              </span>
            )}
          </span>
        ),
    },
    {
      chave: 'status',
      titulo: 'Situação',
      valor: (c) => STATUS_COMISSAO[c.status as StatusComissao] ?? c.status,
      celula: (c) => (
        <Badge
          tom={
            c.tipo === 'estorno' && c.status === 'prevista'
              ? 'erro'
              : (TOM_COMISSAO[c.status as StatusComissao] ?? 'neutro')
          }
        >
          {c.tipo === 'estorno' ? 'Estorno · ' : ''}
          {STATUS_COMISSAO[c.status as StatusComissao] ?? c.status}
        </Badge>
      ),
    },
    {
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      texto: () => '',
      celula: (c) => <Acoes c={c} />,
    },
  ]
  return (
    <TabelaDados
      linhas={linhas}
      colunas={colunas}
      chaveLinha={(c) => c.id}
      porPagina={porPagina}
      buscaPlaceholder="Buscar cliente ou apólice…"
      nomeArquivo={nomeArquivo}
      tituloCartao={(c) =>
        `${competenciaTexto(c.competencia)} · ${formatarMoeda(c.valor_corretora)}`
      }
      filtros={[
        {
          chave: 'status',
          titulo: 'Situação',
          opcoes: Object.values(STATUS_COMISSAO).map((s) => ({ valor: s, rotulo: s })),
        },
      ]}
      vazio={<p className="text-muted-foreground py-6 text-center text-sm">Nenhuma comissão.</p>}
    />
  )
}
