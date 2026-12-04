'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileText, MoreHorizontal, Paperclip, Pencil, Plus, Printer, Trophy } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { FORMAS_PAGAMENTO } from '@/features/apolices/esquemas'
import { urlDocumento } from '@/features/documentos/acoes'
import { EnvioDocumentos, type OpcaoTipo } from '@/features/documentos/componentes/envio-documentos'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { excluirCotacao, mudarStatusCotacao, salvarCotacao } from '../acoes'
import { STATUS_COTACAO, TOM_COTACAO, type StatusCotacao } from '../esquemas'

type Opcao = { id: string; nome: string }
export type LinhaCotacao = {
  id: string
  seguradora_id: string
  produto_id: string | null
  numero_cotacao: string | null
  premio_liquido: number | null
  premio_total: number | null
  forma_pagamento: string | null
  qtd_parcelas: number | null
  franquia: string | null
  coberturas: string | null
  percentual_comissao: number | null
  validade: string | null
  status: string
  observacoes: string | null
  seguradoras: { nome: string } | null
  produtos: { nome: string | null } | null
  documentos: {
    id: string
    nome: string
    excluido_em: string | null
    versao_atual: number
    documento_versoes: { id: string; versao: number }[]
  }[]
}

const centavos = (v: number | null | undefined) => (v ? String(Math.round(v * 100)) : '')
const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v).replace('.', ',')

function CamposCotacao({
  c,
  alvo,
  seguradoras,
  produtos,
  erros,
}: {
  c?: LinhaCotacao
  alvo: { oportunidade?: string; renovacao?: string }
  seguradoras: Opcao[]
  produtos: (Opcao & { seguradora_id: string })[]
  erros: Record<string, string>
}) {
  const [seguradora, setSeguradora] = useState(c?.seguradora_id ?? '')
  const doSeguradora = produtos.filter((p) => p.seguradora_id === seguradora)
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input type="hidden" name="oportunidade_id" value={alvo.oportunidade ?? ''} />
      <input type="hidden" name="renovacao_id" value={alvo.renovacao ?? ''} />
      <CampoSelecao
        nome="seguradora_id"
        rotulo="Seguradora"
        value={seguradora}
        onChange={(e) => setSeguradora(e.target.value)}
        erro={erros.seguradora_id}
      >
        <option value="">Escolha…</option>
        {seguradoras.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
      </CampoSelecao>
      <CampoSelecao
        nome="produto_id"
        rotulo="Produto"
        defaultValue={c?.produto_id ?? ''}
        key={seguradora}
        erro={erros.produto_id}
      >
        <option value="">—</option>
        {doSeguradora.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </CampoSelecao>
      <CampoSelecao
        nome="status"
        rotulo="Situação"
        defaultValue={c?.status ?? 'recebida'}
        erro={erros.status}
      >
        {Object.entries(STATUS_COTACAO).map(([k, r]) => (
          <option key={k} value={k}>
            {r}
          </option>
        ))}
      </CampoSelecao>
      <div className="space-y-1.5">
        <Label htmlFor="numero_cotacao">Nº da cotação</Label>
        <Input id="numero_cotacao" name="numero_cotacao" defaultValue={c?.numero_cotacao ?? ''} />
      </div>
      <CampoMascara
        nome="premio_liquido"
        rotulo="Prêmio líquido (R$)"
        mascara="moeda"
        valorInicial={centavos(c?.premio_liquido)}
        erro={erros.premio_liquido}
      />
      <CampoMascara
        nome="premio_total"
        rotulo="Prêmio total (R$)"
        mascara="moeda"
        valorInicial={centavos(c?.premio_total)}
        erro={erros.premio_total}
      />
      <CampoSelecao
        nome="forma_pagamento"
        rotulo="Forma de pagamento"
        defaultValue={c?.forma_pagamento ?? ''}
        erro={erros.forma_pagamento}
      >
        <option value="">—</option>
        {Object.entries(FORMAS_PAGAMENTO).map(([k, r]) => (
          <option key={k} value={k}>
            {r}
          </option>
        ))}
      </CampoSelecao>
      <div className="space-y-1.5">
        <Label htmlFor="qtd_parcelas">Parcelas</Label>
        <Input
          id="qtd_parcelas"
          name="qtd_parcelas"
          inputMode="numeric"
          defaultValue={c?.qtd_parcelas ?? ''}
          aria-invalid={erros.qtd_parcelas ? true : undefined}
        />
        {erros.qtd_parcelas && <p className="text-status-erro text-sm">{erros.qtd_parcelas}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="percentual_comissao">Comissão (%)</Label>
        <Input
          id="percentual_comissao"
          name="percentual_comissao"
          inputMode="decimal"
          defaultValue={pct(c?.percentual_comissao)}
          aria-invalid={erros.percentual_comissao ? true : undefined}
        />
        {erros.percentual_comissao && (
          <p className="text-status-erro text-sm">{erros.percentual_comissao}</p>
        )}
      </div>
      <CampoMascara
        nome="validade"
        rotulo="Validade da cotação"
        mascara="data"
        valorInicial={c?.validade ? formatarData(c.validade) : ''}
        erro={erros.validade}
      />
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="franquia">Franquia</Label>
        <Input id="franquia" name="franquia" defaultValue={c?.franquia ?? ''} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="coberturas">Coberturas e diferenças</Label>
        <Textarea
          id="coberturas"
          name="coberturas"
          rows={3}
          defaultValue={c?.coberturas ?? ''}
          placeholder="O que entra no comparativo para o cliente"
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="observacoes_cot">Observações internas</Label>
        <Textarea
          id="observacoes_cot"
          name="observacoes"
          rows={2}
          defaultValue={c?.observacoes ?? ''}
        />
      </div>
    </div>
  )
}

async function abrir(versaoId: string) {
  // Abre a aba antes do await para o navegador não bloquear como pop-up.
  const aba = window.open('', '_blank')
  const r = await urlDocumento(versaoId)
  if ('url' in r && r.url) {
    if (aba) {
      aba.opener = null
      aba.location.href = r.url
    } else window.location.href = r.url
  } else {
    aba?.close()
    toast.error(r.erro ?? 'Não foi possível abrir.')
  }
}

export function Cotacoes({
  cotacoes,
  alvo,
  clienteId,
  seguradoras,
  produtos,
  tiposDocumento,
}: {
  cotacoes: LinhaCotacao[]
  alvo: { oportunidade?: string; renovacao?: string }
  clienteId: string
  seguradoras: Opcao[]
  produtos: (Opcao & { seguradora_id: string })[]
  tiposDocumento: OpcaoTipo[]
}) {
  const router = useRouter()
  const [, iniciar] = useTransition()
  const [anexando, setAnexando] = useState<LinhaCotacao | null>(null)
  const validas = cotacoes.filter(
    (c) => (c.status === 'recebida' || c.status === 'escolhida') && c.premio_total,
  )
  const menor = validas.length > 1 ? Math.min(...validas.map((c) => c.premio_total!)) : null
  const tipoCotacao = tiposDocumento.find((t) => t.nome.toLowerCase().startsWith('cotação'))
  const tiposCot = tipoCotacao
    ? [tipoCotacao, ...tiposDocumento.filter((t) => t !== tipoCotacao)]
    : tiposDocumento
  const parametro = alvo.oportunidade
    ? `oportunidade=${alvo.oportunidade}`
    : `renovacao=${alvo.renovacao}`

  function mudar(c: LinhaCotacao, status: StatusCotacao) {
    iniciar(async () => {
      const r = await mudarStatusCotacao(c.id, status)
      if (r.erro) toast.error(r.erro)
      else {
        toast.success(`${c.seguradoras?.nome}: ${STATUS_COTACAO[status]}`)
        router.refresh()
      }
    })
  }

  const nova = (
    <DialogoFormulario
      titulo="Registrar cotação"
      descricao="Cotação feita no portal da seguradora. Anexe o PDF depois de salvar."
      mensagemOk="Cotação registrada."
      acao={salvarCotacao}
      gatilho={
        <Button size="sm">
          <Plus aria-hidden /> Registrar cotação
        </Button>
      }
    >
      {(estado) => (
        <CamposCotacao
          alvo={alvo}
          seguradoras={seguradoras}
          produtos={produtos}
          erros={estado.campos ?? {}}
        />
      )}
    </DialogoFormulario>
  )

  return (
    <section aria-labelledby="titulo-cotacoes" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-cotacoes" className="font-semibold">
          Cotações{' '}
          {cotacoes.length > 0 && (
            <span className="text-muted-foreground font-normal">({cotacoes.length})</span>
          )}
        </h2>
        <div className="flex flex-wrap gap-2">
          {validas.length > 0 && (
            <Button asChild size="sm" variant="contorno">
              <Link href={`/comparativo?${parametro}`} target="_blank">
                <Printer aria-hidden /> Comparativo para o cliente
              </Link>
            </Button>
          )}
          {nova}
        </div>
      </div>
      {cotacoes.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma cotação ainda"
          descricao="Registre aqui o resultado de cada seguradora para comparar e montar o comparativo."
          className="py-6"
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {cotacoes.map((c) => {
            const docs = c.documentos.filter((d) => !d.excluido_em)
            const maisBarata = menor !== null && c.premio_total === menor && validas.includes(c)
            return (
              <li
                key={c.id}
                className={cn(
                  'border-border bg-card rounded-cartao space-y-2 border p-4',
                  c.status === 'escolhida' && 'border-status-ok ring-status-ok/30 ring-2',
                  (c.status === 'descartada' || c.status === 'recusada') && 'opacity-70',
                )}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.seguradoras?.nome}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[c.produtos?.nome, c.numero_cotacao ? `nº ${c.numero_cotacao}` : null]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </div>
                  <Badge tom={TOM_COTACAO[c.status as StatusCotacao] ?? 'neutro'}>
                    {STATUS_COTACAO[c.status as StatusCotacao] ?? c.status}
                  </Badge>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className="text-muted-foreground hover:bg-muted flex size-9 items-center justify-center rounded-full"
                      aria-label={`Ações da cotação ${c.seguradoras?.nome}`}
                    >
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Marcar como</DropdownMenuLabel>
                      {(Object.keys(STATUS_COTACAO) as StatusCotacao[])
                        .filter((s) => s !== c.status)
                        .map((s) => (
                          <DropdownMenuItem key={s} onSelect={() => mudar(c, s)}>
                            {STATUS_COTACAO[s]}
                          </DropdownMenuItem>
                        ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => setAnexando(c)}>
                        <Paperclip className="size-4" aria-hidden /> Anexar PDF
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="text-2xl font-semibold tabular-nums">
                  {c.premio_total ? (
                    formatarMoeda(c.premio_total)
                  ) : (
                    <span className="text-muted-foreground text-base font-normal">Sem valor</span>
                  )}
                  {maisBarata && (
                    <span className="text-status-ok ml-2 inline-flex items-center gap-1 align-middle text-xs font-medium">
                      <Trophy className="size-3.5" aria-hidden /> Menor prêmio
                    </span>
                  )}
                </p>
                <dl className="text-muted-foreground grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  {c.premio_liquido !== null && (
                    <>
                      <dt>Líquido</dt>
                      <dd className="text-foreground text-right tabular-nums">
                        {formatarMoeda(c.premio_liquido)}
                      </dd>
                    </>
                  )}
                  {(c.forma_pagamento || c.qtd_parcelas) && (
                    <>
                      <dt>Pagamento</dt>
                      <dd className="text-foreground text-right">
                        {[
                          c.forma_pagamento
                            ? FORMAS_PAGAMENTO[c.forma_pagamento as keyof typeof FORMAS_PAGAMENTO]
                            : null,
                          c.qtd_parcelas ? `${c.qtd_parcelas}x` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </>
                  )}
                  {c.percentual_comissao !== null && (
                    <>
                      <dt>Comissão</dt>
                      <dd className="text-foreground text-right">{pct(c.percentual_comissao)}%</dd>
                    </>
                  )}
                  {c.validade && (
                    <>
                      <dt>Validade</dt>
                      <dd className="text-foreground text-right">{formatarData(c.validade)}</dd>
                    </>
                  )}
                  {c.franquia && (
                    <>
                      <dt>Franquia</dt>
                      <dd className="text-foreground text-right">{c.franquia}</dd>
                    </>
                  )}
                </dl>
                {c.coberturas && <p className="text-sm whitespace-pre-line">{c.coberturas}</p>}
                {docs.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {docs.map((d) => {
                      const v =
                        d.documento_versoes.find((x) => x.versao === d.versao_atual) ??
                        d.documento_versoes[0]
                      return (
                        <li key={d.id}>
                          <Button
                            size="sm"
                            variant="contorno"
                            disabled={!v}
                            onClick={() => v && abrir(v.id)}
                          >
                            <FileText aria-hidden /> {d.nome}
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <div className="flex flex-wrap justify-end gap-1 pt-1">
                  {c.status !== 'escolhida' && c.premio_total !== null && (
                    <Button size="sm" variant="fantasma" onClick={() => mudar(c, 'escolhida')}>
                      Escolher esta
                    </Button>
                  )}
                  <DialogoFormulario
                    titulo="Editar cotação"
                    mensagemOk="Cotação salva."
                    acao={salvarCotacao}
                    gatilho={
                      <Button size="sm" variant="fantasma">
                        <Pencil aria-hidden /> Editar
                      </Button>
                    }
                  >
                    {(estado) => (
                      <CamposCotacao
                        c={c}
                        alvo={alvo}
                        seguradoras={seguradoras}
                        produtos={produtos}
                        erros={estado.campos ?? {}}
                      />
                    )}
                  </DialogoFormulario>
                  <ConfirmarAcao
                    titulo="Excluir esta cotação?"
                    descricao="Os PDFs anexados continuam nos documentos do cliente."
                    textoConfirmar="Excluir cotação"
                    gatilho={
                      <Button size="sm" variant="fantasma" className="text-status-erro">
                        Excluir
                      </Button>
                    }
                    aoConfirmar={async () => {
                      const r = await excluirCotacao(c.id)
                      if (r.erro) toast.error(r.erro)
                      else router.refresh()
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Dialog open={!!anexando} onOpenChange={(a) => !a && setAnexando(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogTitle>Anexar PDF da cotação</DialogTitle>
          <DialogDescription>
            {anexando?.seguradoras?.nome}. O arquivo também fica nos documentos do cliente.
          </DialogDescription>
          {anexando && (
            <div className="mt-4">
              <EnvioDocumentos clienteId={clienteId} tipos={tiposCot} cotacaoId={anexando.id} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
