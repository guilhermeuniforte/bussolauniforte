'use client'

import { useActionState, useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { EscolherCliente } from '@/features/apolices/componentes/formulario-apolice'
import { dividirComissao } from '@/features/apolices/esquemas'
import { MASCARAS } from '@/lib/br/mascaras'
import { dataBrParaIso, moedaParaNumero } from '@/lib/br/validacoes'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { bensDoCliente, salvarOperacao, type EstadoCredito } from '../acoes'
import {
  BASES_COMISSAO,
  ETAPAS_OPERACAO,
  MODALIDADES,
  RECEBIMENTO_CREDITO,
  etapasDaModalidade,
  parcelaConsorcio,
  parcelaPrice,
} from '../esquemas'

type Opcao = { id: string; nome: string }
export type ProdutoOpcao = {
  id: string
  nome: string
  instituicao: string
  modalidade: string
  base_comissao: string
  percentual_comissao: number | null
  meses_comissao: number
  recebimento: string
}
export type ValoresOperacao = Partial<{
  cliente_id: string
  cliente_nome: string
  produto_id: string
  etapa: string
  valor_carta: number | null
  valor_solicitado: number | null
  valor_liberado: number | null
  prazo_meses: number | null
  valor_parcela: number | null
  taxa: number | null
  grupo: string | null
  cota: string | null
  numero_contrato: string | null
  data_contratacao: string | null
  data_liberacao: string | null
  bem_id: string | null
  garantia: string | null
  base_comissao: string
  percentual_comissao: number | null
  meses_comissao: number
  recebimento: string
  percentual_parceiro: number
  motivo: string | null
  observacoes: string | null
  proxima_assembleia: string | null
  lance_percentual: number | null
  corretores: { corretor_id: string; percentual: number }[]
}>

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v).replace('.', ',')
const moedaTexto = (v: number | null | undefined) =>
  v ? MASCARAS.moeda(String(Math.round(v * 100))) : ''
const num = (t: string) => {
  const n = Number(t.replace('%', '').replace(',', '.').trim())
  return t.trim() === '' || !Number.isFinite(n) ? null : n
}

function Campo({
  nome,
  rotulo,
  erro,
  ajuda,
  ...props
}: React.ComponentProps<typeof Input> & {
  nome: string
  rotulo: string
  erro?: string
  ajuda?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input id={nome} name={nome} aria-invalid={erro ? true : undefined} {...props} />
      {ajuda && !erro && <p className="text-muted-foreground text-xs">{ajuda}</p>}
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </div>
  )
}

export function FormularioOperacao({
  id,
  inicial,
  produtos,
  corretores,
  usuarioId,
  bensIniciais = [],
}: {
  id: string | null
  inicial: ValoresOperacao
  produtos: ProdutoOpcao[]
  corretores: Opcao[]
  usuarioId: string
  bensIniciais?: { id: string; descricao: string; tipo: string }[]
}) {
  const [estado, enviar, enviando] = useActionState<EstadoCredito, FormData>(
    salvarOperacao.bind(null, id),
    {},
  )
  const e = estado.campos ?? {}
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(
    inicial.cliente_id ? { id: inicial.cliente_id, nome: inicial.cliente_nome ?? '' } : null,
  )
  const [bens, setBens] = useState(bensIniciais)
  const [produtoId, setProdutoId] = useState(inicial.produto_id ?? '')
  const produto = produtos.find((p) => p.id === produtoId)
  const consorcio = produto?.modalidade === 'consorcio'
  const [etapa, setEtapa] = useState(inicial.etapa ?? 'simulacao')
  const [v, setV] = useState({
    valor_carta: moedaTexto(inicial.valor_carta),
    valor_solicitado: moedaTexto(inicial.valor_solicitado),
    valor_liberado: moedaTexto(inicial.valor_liberado),
    valor_parcela: moedaTexto(inicial.valor_parcela),
    prazo_meses: inicial.prazo_meses ? String(inicial.prazo_meses) : '',
    taxa: pct(inicial.taxa),
    data_contratacao: inicial.data_contratacao ? formatarData(inicial.data_contratacao) : '',
    data_liberacao: inicial.data_liberacao ? formatarData(inicial.data_liberacao) : '',
    proxima_assembleia: inicial.proxima_assembleia ? formatarData(inicial.proxima_assembleia) : '',
    lance_percentual: pct(inicial.lance_percentual),
  })
  const [base, setBase] = useState(inicial.base_comissao ?? 'carta')
  const [percComissao, setPercComissao] = useState(pct(inicial.percentual_comissao))
  const [meses, setMeses] = useState(String(inicial.meses_comissao ?? 1))
  const [recebimento, setRecebimento] = useState(inicial.recebimento ?? 'via_uniforte')
  const [percParceiro, setPercParceiro] = useState(pct(inicial.percentual_parceiro ?? 40))
  const [divisao, setDivisao] = useState(
    (inicial.corretores?.length
      ? inicial.corretores
      : [{ corretor_id: usuarioId, percentual: 100 - (inicial.percentual_parceiro ?? 40) }]
    ).map((c, i) => ({ chave: i, corretor_id: c.corretor_id, percentual: pct(c.percentual) })),
  )

  useEffect(() => {
    if (!cliente || id) return
    let ativo = true
    bensDoCliente(cliente.id).then((b) => ativo && setBens(b))
    return () => {
      ativo = false
    }
  }, [cliente, id])

  function escolherProduto(novo: string) {
    setProdutoId(novo)
    const p = produtos.find((x) => x.id === novo)
    if (!p) return
    setBase(p.base_comissao)
    setPercComissao(pct(p.percentual_comissao))
    setMeses(String(p.meses_comissao))
    setRecebimento(p.recebimento)
    if (!etapasDaModalidade(p.modalidade).includes(etapa as never)) setEtapa('simulacao')
  }

  const mudar = (campo: keyof typeof v, mascara?: 'moeda' | 'data') => ({
    value: v[campo],
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) =>
      setV((a) => ({
        ...a,
        [campo]: mascara ? MASCARAS[mascara](ev.target.value) : ev.target.value,
      })),
  })

  const n = {
    carta: moedaParaNumero(v.valor_carta) ?? 0,
    solicitado: moedaParaNumero(v.valor_solicitado) ?? 0,
    liberado: moedaParaNumero(v.valor_liberado) ?? 0,
    prazo: Number(v.prazo_meses) || 0,
    taxa: num(v.taxa) ?? 0,
  }
  const parcelaSugerida = consorcio
    ? parcelaConsorcio(n.carta, n.taxa, n.prazo)
    : parcelaPrice(n.liberado || n.solicitado, n.taxa, n.prazo)

  const baseValor = base === 'carta' ? n.carta : n.liberado
  const divisaoNum = divisao.map((d) => ({ id: d.corretor_id, percentual: num(d.percentual) ?? 0 }))
  const previsao = dividirComissao(baseValor, num(percComissao), num(percParceiro) ?? 0, divisaoNum)
  const somaDivisao =
    Math.round(
      (divisaoNum.reduce((s, d) => s + d.percentual, 0) + (num(percParceiro) ?? 0)) * 100,
    ) / 100
  const etapas = produto ? etapasDaModalidade(produto.modalidade) : etapasDaModalidade('outro')
  const precisaMotivo = etapa === 'recusada' || etapa === 'cancelada'

  const porInstituicao = new Map<string, ProdutoOpcao[]>()
  for (const p of produtos)
    porInstituicao.set(p.instituicao, [...(porInstituicao.get(p.instituicao) ?? []), p])

  return (
    <form action={enviar} className="space-y-6" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      <input type="hidden" name="cliente_id" value={cliente?.id ?? ''} />
      <input
        type="hidden"
        name="data_contratacao"
        value={dataBrParaIso(v.data_contratacao) ?? v.data_contratacao}
      />
      <input
        type="hidden"
        name="proxima_assembleia"
        value={consorcio ? (dataBrParaIso(v.proxima_assembleia) ?? v.proxima_assembleia) : ''}
      />
      <input
        type="hidden"
        name="data_liberacao"
        value={dataBrParaIso(v.data_liberacao) ?? v.data_liberacao}
      />
      <input
        type="hidden"
        name="corretores"
        value={JSON.stringify(
          divisao
            .filter((d) => d.corretor_id)
            .map((d) => ({ corretor_id: d.corretor_id, percentual: num(d.percentual) ?? 0 })),
        )}
      />

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Cliente e produto</h2>
        {id ? (
          <p className="border-border rounded-campo flex min-h-11 items-center border px-4 text-sm font-medium">
            {cliente?.nome}
          </p>
        ) : (
          <EscolherCliente
            valor={cliente}
            aoEscolher={(c) => setCliente(c ? { id: c.id, nome: c.nome } : null)}
          />
        )}
        {e.cliente_id && <p className="text-status-erro text-sm">{e.cliente_id}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelecao
            nome="produto_id"
            rotulo="Produto"
            value={produtoId}
            onChange={(ev) => escolherProduto(ev.target.value)}
            erro={e.produto_id}
          >
            <option value="">Escolha…</option>
            {[...porInstituicao.entries()].map(([inst, lista]) => (
              <optgroup key={inst} label={inst}>
                {lista.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} ({MODALIDADES[p.modalidade as keyof typeof MODALIDADES]})
                  </option>
                ))}
              </optgroup>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="etapa"
            rotulo="Etapa"
            value={etapa}
            onChange={(ev) => setEtapa(ev.target.value)}
            erro={e.etapa}
          >
            {etapas.map((k) => (
              <option key={k} value={k}>
                {ETAPAS_OPERACAO[k]}
              </option>
            ))}
          </CampoSelecao>
          {precisaMotivo && (
            <div className="sm:col-span-2">
              <Campo
                key="motivo"
                nome="motivo"
                rotulo="Motivo"
                defaultValue={inicial.motivo ?? ''}
                erro={e.motivo}
              />
            </div>
          )}
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">{consorcio ? 'Carta de crédito' : 'Valores'}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {consorcio ? (
            <>
              <Campo
                key="valor_carta"
                nome="valor_carta"
                rotulo="Valor da carta (R$)"
                inputMode="numeric"
                {...mudar('valor_carta', 'moeda')}
                erro={e.valor_carta}
              />
              <Campo
                key="grupo"
                nome="grupo"
                rotulo="Grupo"
                defaultValue={inicial.grupo ?? ''}
                erro={e.grupo}
              />
              <Campo
                key="cota"
                nome="cota"
                rotulo="Cota"
                defaultValue={inicial.cota ?? ''}
                erro={e.cota}
              />
              <Campo
                key="taxa"
                nome="taxa"
                rotulo="Taxa de administração total (%)"
                inputMode="decimal"
                {...mudar('taxa')}
                erro={e.taxa}
              />
              <Campo
                key="proxima_assembleia_txt"
                nome="proxima_assembleia_txt"
                rotulo="Próxima assembleia"
                placeholder="dd/mm/aaaa"
                inputMode="numeric"
                ajuda="Usada no Painel para as cotas mais próximas da contemplação."
                {...mudar('proxima_assembleia', 'data')}
                erro={e.proxima_assembleia}
              />
              <Campo
                key="lance_percentual"
                nome="lance_percentual"
                rotulo="Lance ofertado (% da carta)"
                inputMode="decimal"
                {...mudar('lance_percentual')}
                erro={e.lance_percentual}
              />
            </>
          ) : (
            <>
              <Campo
                key="valor_solicitado"
                nome="valor_solicitado"
                rotulo="Valor solicitado (R$)"
                inputMode="numeric"
                {...mudar('valor_solicitado', 'moeda')}
                erro={e.valor_solicitado}
              />
              <Campo
                key="valor_liberado"
                nome="valor_liberado"
                rotulo="Valor liberado (R$)"
                inputMode="numeric"
                {...mudar('valor_liberado', 'moeda')}
                erro={e.valor_liberado}
              />
              <Campo
                key="taxa"
                nome="taxa"
                rotulo="Juros ao mês (%)"
                inputMode="decimal"
                {...mudar('taxa')}
                erro={e.taxa}
              />
              <Campo
                key="numero_contrato"
                nome="numero_contrato"
                rotulo="Nº do contrato"
                defaultValue={inicial.numero_contrato ?? ''}
                erro={e.numero_contrato}
              />
            </>
          )}
          {consorcio && <input type="hidden" name="valor_liberado" value={v.valor_liberado} />}
          {!consorcio && <input type="hidden" name="valor_carta" value={v.valor_carta} />}
          <Campo
            key="prazo_meses"
            nome="prazo_meses"
            rotulo="Prazo (meses)"
            inputMode="numeric"
            {...mudar('prazo_meses')}
            erro={e.prazo_meses}
          />
          <div className="space-y-1.5">
            <Label htmlFor="valor_parcela">Parcela (R$)</Label>
            <div className="flex gap-2">
              <Input
                id="valor_parcela"
                name="valor_parcela"
                inputMode="numeric"
                {...mudar('valor_parcela', 'moeda')}
                aria-invalid={e.valor_parcela ? true : undefined}
              />
              {parcelaSugerida && (
                <Button
                  type="button"
                  variant="contorno"
                  size="sm"
                  className="shrink-0 self-center"
                  onClick={() =>
                    setV((a) => ({ ...a, valor_parcela: moedaTexto(parcelaSugerida) }))
                  }
                >
                  Usar {formatarMoeda(parcelaSugerida)}
                </Button>
              )}
            </div>
            <p className="text-muted-foreground text-xs">
              {consorcio ? 'Estimativa: (carta + taxa) ÷ prazo.' : 'Estimativa pela tabela Price.'}{' '}
              Confira com a instituição.
            </p>
          </div>
          {consorcio && (
            <input type="hidden" name="numero_contrato" value={inicial.numero_contrato ?? ''} />
          )}
          <Campo
            key="data_contratacao_txt"
            nome="data_contratacao_txt"
            rotulo={consorcio ? 'Data da adesão' : 'Data da contratação'}
            placeholder="dd/mm/aaaa"
            inputMode="numeric"
            {...mudar('data_contratacao', 'data')}
            erro={e.data_contratacao}
          />
          <Campo
            key="data_liberacao_txt"
            nome="data_liberacao_txt"
            rotulo={consorcio ? 'Data da contemplação' : 'Data da liberação'}
            placeholder="dd/mm/aaaa"
            inputMode="numeric"
            {...mudar('data_liberacao', 'data')}
            erro={e.data_liberacao}
          />
          {consorcio && (
            <Campo
              key="valor_liberado_txt"
              nome="valor_liberado_txt"
              rotulo="Crédito liberado na contemplação (R$)"
              inputMode="numeric"
              {...mudar('valor_liberado', 'moeda')}
            />
          )}
        </div>
        {!consorcio && (
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoSelecao
              nome="bem_id"
              rotulo="Bem em garantia"
              defaultValue={inicial.bem_id ?? ''}
              erro={e.bem_id}
            >
              <option value="">
                {bens.length ? 'Nenhum / não cadastrado' : 'Cliente sem bens cadastrados'}
              </option>
              {bens.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.descricao}
                </option>
              ))}
            </CampoSelecao>
            <Campo
              key="garantia"
              nome="garantia"
              rotulo="Descrição da garantia"
              defaultValue={inicial.garantia ?? ''}
              erro={e.garantia}
              placeholder="Ex.: apartamento matrícula 12.345"
            />
          </div>
        )}
        {consorcio && <input type="hidden" name="bem_id" value={inicial.bem_id ?? ''} />}
      </Card>

      <Card className="space-y-4 p-5">
        <div>
          <h2 className="font-semibold">Comissão</h2>
          <p className="text-muted-foreground text-sm">
            Vem do produto; ajuste se esta venda tiver condição diferente.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CampoSelecao
            nome="base_comissao"
            rotulo="Calculada"
            value={base}
            onChange={(ev) => setBase(ev.target.value)}
            erro={e.base_comissao}
          >
            {Object.entries(BASES_COMISSAO).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            key="percentual_comissao"
            nome="percentual_comissao"
            rotulo="Comissão (%)"
            inputMode="decimal"
            value={percComissao}
            onChange={(ev) => setPercComissao(ev.target.value)}
            erro={e.percentual_comissao}
          />
          <Campo
            key="meses_comissao"
            nome="meses_comissao"
            rotulo="Paga em (meses)"
            inputMode="numeric"
            value={meses}
            onChange={(ev) => setMeses(ev.target.value)}
            erro={e.meses_comissao}
          />
          <CampoSelecao
            nome="recebimento"
            rotulo="Como chega"
            value={recebimento}
            onChange={(ev) => setRecebimento(ev.target.value)}
            erro={e.recebimento}
          >
            {Object.entries(RECEBIMENTO_CREDITO).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Divisão da comissão (% da comissão total)</legend>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_8rem]">
            <p className="text-sm">Uniforte (parceiro)</p>
            <Input
              aria-label="Percentual do parceiro"
              name="percentual_parceiro"
              inputMode="decimal"
              value={percParceiro}
              onChange={(ev) => setPercParceiro(ev.target.value)}
            />
          </div>
          {divisao.map((d, i) => (
            <div key={d.chave} className="grid items-end gap-3 sm:grid-cols-[1fr_8rem_auto]">
              <select
                aria-label={`Corretor ${i + 1}`}
                className="rounded-campo border-border bg-background min-h-11 border px-4 text-sm"
                value={d.corretor_id}
                onChange={(ev) =>
                  setDivisao((a) =>
                    a.map((x) =>
                      x.chave === d.chave ? { ...x, corretor_id: ev.target.value } : x,
                    ),
                  )
                }
              >
                <option value="">Escolha…</option>
                {corretores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
              <Input
                aria-label={`Percentual do corretor ${i + 1}`}
                inputMode="decimal"
                value={d.percentual}
                onChange={(ev) =>
                  setDivisao((a) =>
                    a.map((x) => (x.chave === d.chave ? { ...x, percentual: ev.target.value } : x)),
                  )
                }
              />
              <Button
                type="button"
                variant="fantasma"
                size="sm"
                aria-label="Remover corretor"
                disabled={divisao.length === 1}
                onClick={() => setDivisao((a) => a.filter((x) => x.chave !== d.chave))}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="contorno"
              size="sm"
              onClick={() =>
                setDivisao((a) => [...a, { chave: Date.now(), corretor_id: '', percentual: '' }])
              }
            >
              <Plus aria-hidden /> Adicionar corretor
            </Button>
            <p
              className={
                somaDivisao === 100 ? 'text-muted-foreground text-sm' : 'text-status-erro text-sm'
              }
            >
              Soma: {String(somaDivisao).replace('.', ',')}%
            </p>
          </div>
          {e.corretores && <p className="text-status-erro text-sm">{e.corretores}</p>}
        </fieldset>

        <div className="bg-muted/60 rounded-campo space-y-1 p-4 text-sm">
          <p>
            Comissão total prevista: <strong>{formatarMoeda(previsao.total)}</strong>
            {Number(meses) > 1 &&
              ` (${meses}× de ${formatarMoeda(Math.round((previsao.total / Number(meses)) * 100) / 100)})`}
            {baseValor === 0 && (
              <span className="text-muted-foreground">
                {' '}
                — informe o valor {base === 'carta' ? 'da carta' : 'liberado'}
              </span>
            )}
          </p>
          <p className="text-muted-foreground">
            Uniforte {formatarMoeda(previsao.parceiro)} ·{' '}
            {previsao.corretores
              .map(
                (c) =>
                  `${corretores.find((x) => x.id === c.id)?.nome.split(' ')[0] ?? '—'} ${formatarMoeda(c.valor)}`,
              )
              .join(' · ')}
          </p>
          <p className="text-muted-foreground text-xs">
            A comissão entra no financeiro quando{' '}
            {base === 'carta' ? 'o consórcio é contratado' : 'o crédito é liberado'}.
          </p>
        </div>
      </Card>

      <Card className="space-y-2 p-5">
        <Label htmlFor="observacoes">Observações</Label>
        <Textarea
          id="observacoes"
          name="observacoes"
          rows={3}
          defaultValue={inicial.observacoes ?? ''}
        />
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : id ? 'Salvar alterações' : 'Cadastrar operação'}
        </Button>
      </div>
    </form>
  )
}
