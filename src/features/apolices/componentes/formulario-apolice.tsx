'use client'

import { useActionState, useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, Check, Loader2, Plus, Search, Trash2, UserRound } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { buscarClientesRapido } from '@/features/clientes/acoes'
import { MASCARAS, mascaraCpfCnpj } from '@/lib/br/mascaras'
import { dataBrParaIso, moedaParaNumero } from '@/lib/br/validacoes'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { salvarApolice, sugerirComissao, type EstadoApolice } from '../acoes'
import {
  dividirComissao,
  FORMAS_PAGAMENTO,
  PAGAMENTO_COMISSAO,
  RECEBIMENTO_COMISSAO,
  fimSugerido,
  premioTotal,
  valorIof,
  TIPOS_APOLICE,
} from '../esquemas'

type Opcao = { id: string; nome: string }
type OpcoesForm = {
  seguradoras: Opcao[]
  ramos: Opcao[]
  produtos: (Opcao & { seguradora_id: string; ramos: string[] })[]
  parceiros: Opcao[]
  corretores: Opcao[]
}
export type ValoresIniciaisApolice = Partial<{
  cliente_id: string
  cliente_nome: string
  seguradora_id: string
  ramo_id: string
  produto_id: string | null
  parceiro_id: string | null
  numero_apolice: string | null
  numero_proposta: string | null
  tipo: string
  inicio_vigencia: string
  fim_vigencia: string
  emitida_em: string | null
  premio_liquido: number
  percentual_iof: number | null
  iof: number
  outros_adicionais: number
  forma_pagamento: string | null
  comissao_recebimento: string
  comissao_pagamento: string
  qtd_parcelas: number
  percentual_comissao: number | null
  percentual_parceiro: number
  apolice_anterior_id: string | null
  oportunidade_id: string | null
  observacoes: string | null
  corretores: { corretor_id: string; percentual: number }[]
}>

const ETAPAS = ['Cliente', 'Seguro', 'Valores e comissão'] as const
const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v).replace('.', ',')
const num = (t: string) => {
  const n = Number(t.replace('%', '').replace(',', '.').trim())
  return t.trim() === '' || !Number.isFinite(n) ? null : n
}
const moedaTexto = (v: number | undefined) => (v ? MASCARAS.moeda(String(Math.round(v * 100))) : '')
const isoParaBr = (v: string | null | undefined) => (v ? formatarData(v) : '')

function Campo({
  nome,
  rotulo,
  erro,
  ...props
}: React.ComponentProps<typeof Input> & { nome: string; rotulo: string; erro?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input id={nome} name={nome} aria-invalid={erro ? true : undefined} {...props} />
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </div>
  )
}

export function EscolherCliente({
  valor,
  aoEscolher,
}: {
  valor: { id: string; nome: string } | null
  aoEscolher: (c: { id: string; nome: string; responsavelId?: string } | null) => void
}) {
  const [termo, setTermo] = useState('')
  const [opcoes, setOpcoes] = useState<Awaited<ReturnType<typeof buscarClientesRapido>>>([])
  const [buscando, iniciar] = useTransition()
  useEffect(() => {
    if (termo.trim().length < 2) return
    const t = setTimeout(
      () => iniciar(async () => setOpcoes(await buscarClientesRapido(termo))),
      300,
    )
    return () => clearTimeout(t)
  }, [termo])

  if (valor) {
    return (
      <div className="border-border rounded-campo flex min-h-11 items-center justify-between border px-4 text-sm">
        <span className="font-medium">{valor.nome}</span>
        <Button type="button" size="sm" variant="fantasma" onClick={() => aoEscolher(null)}>
          Trocar
        </Button>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          aria-label="Buscar cliente"
          className="pl-10"
          placeholder="Nome, CPF/CNPJ ou placa…"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          autoFocus
        />
        {buscando && (
          <Loader2
            className="text-muted-foreground absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin"
            aria-hidden
          />
        )}
      </div>
      {termo.trim().length >= 2 && (
        <ul className="border-border rounded-campo max-h-64 overflow-y-auto border">
          {opcoes.length === 0 && !buscando && (
            <li className="text-muted-foreground px-3 py-3 text-sm">
              Nenhum cliente encontrado. Cadastre em Clientes primeiro.
            </li>
          )}
          {opcoes.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="hover:bg-muted flex w-full items-center gap-3 px-3 py-2 text-left text-sm"
                onClick={() => aoEscolher({ id: o.id, nome: o.nome })}
              >
                {o.tipo === 'pj' ? (
                  <Building2 className="size-4" aria-hidden />
                ) : (
                  <UserRound className="size-4" aria-hidden />
                )}
                <span className="flex-1">
                  {o.nome}
                  <span className="text-muted-foreground block text-xs">
                    {[o.documento ? mascaraCpfCnpj(o.documento) : null, o.cidade]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function FormularioApolice({
  apoliceId,
  inicial,
  opcoes,
  usuarioId,
  responsavelId,
  uniforteId,
}: {
  apoliceId?: string
  inicial: ValoresIniciaisApolice
  opcoes: OpcoesForm
  usuarioId: string
  responsavelId?: string | null
  uniforteId?: string | null
}) {
  const router = useRouter()
  const [estado, enviar, enviando] = useActionState<EstadoApolice, FormData>(
    salvarApolice.bind(null, apoliceId ?? null),
    {},
  )
  const [etapa, setEtapa] = useState(inicial.cliente_id ? 1 : 0)
  const [aviso, setAviso] = useState<string | null>(null)

  const [cliente, setCliente] = useState(
    inicial.cliente_id ? { id: inicial.cliente_id, nome: inicial.cliente_nome ?? 'Cliente' } : null,
  )
  const [seguradoraId, setSeguradoraId] = useState(inicial.seguradora_id ?? '')
  const [produtoId, setProdutoId] = useState(inicial.produto_id ?? '')
  const [ramoId, setRamoId] = useState(inicial.ramo_id ?? '')
  const [inicio, setInicio] = useState(isoParaBr(inicial.inicio_vigencia))
  const [fim, setFim] = useState(isoParaBr(inicial.fim_vigencia))
  const [valores, setValores] = useState({
    premio_liquido: moedaTexto(inicial.premio_liquido),
    outros_adicionais: moedaTexto(inicial.outros_adicionais),
  })
  // IOF em %: apólice nova começa com 7,38%; apólice antiga sem % guardado deriva do valor.
  const [percIof, setPercIof] = useState(() => {
    if (inicial.percentual_iof !== null && inicial.percentual_iof !== undefined)
      return pct(inicial.percentual_iof)
    if (inicial.premio_liquido && inicial.iof)
      return pct(Math.round((inicial.iof / inicial.premio_liquido) * 10000) / 100)
    return apoliceId ? '' : '7,38'
  })
  const [percComissao, setPercComissao] = useState(pct(inicial.percentual_comissao))
  const [percParceiro, setPercParceiro] = useState(pct(inicial.percentual_parceiro ?? 40))
  const [parceiroId, setParceiroId] = useState(inicial.parceiro_id ?? uniforteId ?? '')
  const [corretores, setCorretores] = useState<
    { chave: number; corretor_id: string; percentual: string }[]
  >(
    (inicial.corretores?.length
      ? inicial.corretores
      : [
          {
            corretor_id: responsavelId ?? usuarioId,
            percentual: 100 - (inicial.percentual_parceiro ?? 40),
          },
        ]
    ).map((c, i) => ({ chave: i, corretor_id: c.corretor_id, percentual: pct(c.percentual) })),
  )
  const [buscandoRegra, iniciar] = useTransition()

  const produtosDaSeguradora = opcoes.produtos.filter((p) => p.seguradora_id === seguradoraId)
  const produto = opcoes.produtos.find((p) => p.id === produtoId)
  const ramosDisponiveis = produto
    ? opcoes.ramos.filter((r) => produto.ramos.includes(r.id))
    : opcoes.ramos

  // Percentuais sugeridos pela regra (Módulo 3) quando seguradora/ramo/produto mudam. Só preenche se estiver vazio.
  function sugerir(seg: string, ramo: string, prod: string) {
    if (!seg || !ramo) return
    iniciar(async () => {
      const r = await sugerirComissao(seg, ramo, prod || null)
      if (!r) return
      if (r.percentualComissao !== null)
        setPercComissao((a) => (a === '' ? pct(r.percentualComissao) : a))
      if (r.percentualParceiro !== null && !apoliceId) {
        setPercParceiro(pct(r.percentualParceiro))
        setCorretores((a) =>
          a.length === 1 ? [{ ...a[0], percentual: pct(100 - (r.percentualParceiro ?? 40)) }] : a,
        )
      }
      if (r.parceiroId) setParceiroId((a) => a || r.parceiroId)
    })
  }

  const liquido = moedaParaNumero(valores.premio_liquido) ?? 0
  const valoresNum = {
    premio_liquido: liquido,
    iof: valorIof(liquido, num(percIof)),
    outros_adicionais: moedaParaNumero(valores.outros_adicionais) ?? 0,
  }
  const listaCorretores = corretores.map((c) => ({
    corretor_id: c.corretor_id,
    percentual: num(c.percentual) ?? 0,
  }))
  const nParceiro = num(percParceiro) ?? 0
  const somaDivisao =
    Math.round((nParceiro + listaCorretores.reduce((s, c) => s + c.percentual, 0)) * 100) / 100
  const divisao = dividirComissao(
    valoresNum.premio_liquido,
    num(percComissao),
    nParceiro,
    listaCorretores.map((c) => ({ id: c.corretor_id, percentual: c.percentual })),
  )
  const nomeCorretor = useMemo(
    () => new Map(opcoes.corretores.map((c) => [c.id, c.nome])),
    [opcoes.corretores],
  )

  function avancar() {
    setAviso(null)
    if (etapa === 0 && !cliente) return setAviso('Escolha o cliente.')
    if (etapa === 1) {
      if (!seguradoraId || !ramoId) return setAviso('Escolha a seguradora e o ramo.')
      if (!dataBrParaIso(inicio) || !dataBrParaIso(fim))
        return setAviso('Informe o início e o fim da vigência (dd/mm/aaaa).')
    }
    setEtapa((e) => Math.min(e + 1, ETAPAS.length - 1))
  }

  const erro = (k: string) => estado.campos?.[k]
  const textoMoeda = (k: keyof typeof valores) => ({
    value: valores[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setValores((a) => ({ ...a, [k]: MASCARAS.moeda(e.target.value) })),
  })

  return (
    <form action={enviar} className="space-y-5" noValidate>
      <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Etapas">
        {ETAPAS.map((nome, i) => (
          <li key={nome} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => i < etapa && setEtapa(i)}
              className={cn(
                'flex min-h-9 items-center gap-2 rounded-full border px-3',
                i === etapa
                  ? 'bg-menu-ativo text-menu-ativo-texto border-transparent'
                  : i < etapa
                    ? 'border-border'
                    : 'border-border text-muted-foreground',
              )}
              aria-current={i === etapa ? 'step' : undefined}
            >
              {i < etapa ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <span className="text-xs">{i + 1}</span>
              )}{' '}
              {nome}
            </button>
          </li>
        ))}
      </ol>

      {estado.erro && (
        <Alert tom="erro">
          {estado.erro}
          {estado.campos && (
            <ul className="mt-1 list-disc pl-5">
              {Object.entries(estado.campos).map(([k, m]) => (
                <li key={k}>{m}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}
      {aviso && <Alert tom="atencao">{aviso}</Alert>}

      {/* Etapa 1 — cliente */}
      <Card className={cn('space-y-3 p-5', etapa !== 0 && 'hidden')}>
        <h2 className="font-semibold">Cliente</h2>
        <input type="hidden" name="cliente_id" value={cliente?.id ?? ''} />
        <EscolherCliente valor={cliente} aoEscolher={setCliente} />
        {erro('cliente_id') && <p className="text-status-erro text-sm">{erro('cliente_id')}</p>}
      </Card>

      {/* Etapa 2 — seguro */}
      <Card className={cn('space-y-4 p-5', etapa !== 1 && 'hidden')}>
        <h2 className="font-semibold">
          Seguro{' '}
          {cliente && <span className="text-muted-foreground font-normal">· {cliente.nome}</span>}
        </h2>
        <input type="hidden" name="apolice_anterior_id" value={inicial.apolice_anterior_id ?? ''} />
        <input type="hidden" name="oportunidade_id" value={inicial.oportunidade_id ?? ''} />
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoSelecao
            nome="seguradora_id"
            rotulo="Seguradora"
            value={seguradoraId}
            onChange={(e) => {
              setSeguradoraId(e.target.value)
              setProdutoId('')
              sugerir(e.target.value, ramoId, '')
            }}
            erro={erro('seguradora_id')}
          >
            <option value="">Escolha…</option>
            {opcoes.seguradoras.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="produto_id"
            rotulo="Produto (opcional)"
            value={produtoId}
            disabled={!produtosDaSeguradora.length}
            onChange={(e) => {
              const novo = opcoes.produtos.find((p) => p.id === e.target.value)
              const ramo = novo && !novo.ramos.includes(ramoId) ? (novo.ramos[0] ?? '') : ramoId
              setProdutoId(e.target.value)
              setRamoId(ramo)
              sugerir(seguradoraId, ramo, e.target.value)
            }}
          >
            <option value="">
              {produtosDaSeguradora.length ? 'Nenhum' : 'Sem produtos cadastrados'}
            </option>
            {produtosDaSeguradora.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="ramo_id"
            rotulo="Ramo"
            value={ramoId}
            onChange={(e) => {
              setRamoId(e.target.value)
              sugerir(seguradoraId, e.target.value, produtoId)
            }}
            erro={erro('ramo_id')}
          >
            <option value="">Escolha…</option>
            {ramosDisponiveis.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </CampoSelecao>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoSelecao nome="tipo" rotulo="Tipo" defaultValue={inicial.tipo ?? 'individual'}>
            {Object.entries(TIPOS_APOLICE).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="numero_proposta"
            rotulo="Nº da proposta"
            defaultValue={inicial.numero_proposta ?? ''}
            erro={erro('numero_proposta')}
          />
          <Campo
            nome="numero_apolice"
            rotulo="Nº da apólice"
            defaultValue={inicial.numero_apolice ?? ''}
            erro={erro('numero_apolice')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo
            nome="inicio_vigencia"
            rotulo="Início da vigência"
            inputMode="numeric"
            placeholder="dd/mm/aaaa"
            value={inicio}
            onChange={(e) => {
              const v = MASCARAS.data(e.target.value)
              setInicio(v)
              const iso = dataBrParaIso(v)
              if (iso && !fim) setFim(formatarData(fimSugerido(iso)))
            }}
            erro={erro('inicio_vigencia')}
          />
          <Campo
            nome="fim_vigencia"
            rotulo="Fim da vigência"
            inputMode="numeric"
            placeholder="dd/mm/aaaa"
            value={fim}
            onChange={(e) => setFim(MASCARAS.data(e.target.value))}
            erro={erro('fim_vigencia')}
          />
          <Campo
            nome="emitida_em"
            rotulo="Data de emissão (opcional)"
            inputMode="numeric"
            placeholder="dd/mm/aaaa"
            defaultValue={isoParaBr(inicial.emitida_em)}
            onInput={(e) => (e.currentTarget.value = MASCARAS.data(e.currentTarget.value))}
            erro={erro('emitida_em')}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Sem número de apólice nem data de emissão, ela fica como “Proposta”.
        </p>
        {inicial.apolice_anterior_id && !apoliceId && (
          <label className="flex min-h-10 items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="copiar_itens"
              defaultChecked
              className="size-5 accent-[var(--menu-ativo)]"
            />
            Copiar os itens e coberturas da apólice anterior
          </label>
        )}
      </Card>

      {/* Etapa 3 — valores e comissão */}
      <div className={cn('space-y-5', etapa !== 2 && 'hidden')}>
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Prêmio (o que o cliente paga à seguradora)</h2>
          <div className="grid gap-4 sm:grid-cols-4">
            <Campo
              nome="premio_liquido"
              rotulo="Prêmio líquido"
              inputMode="numeric"
              {...textoMoeda('premio_liquido')}
              erro={erro('premio_liquido')}
            />
            <Campo
              nome="percentual_iof"
              rotulo="IOF (%)"
              inputMode="decimal"
              value={percIof}
              onChange={(e) => setPercIof(e.target.value)}
              erro={erro('percentual_iof')}
            />
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Valor do IOF</p>
              <p
                className="bg-muted rounded-campo flex min-h-11 items-center px-4 text-base tabular-nums"
                aria-label="Valor do IOF calculado"
              >
                {formatarMoeda(valoresNum.iof)}
              </p>
            </div>
            <Campo
              nome="outros_adicionais"
              rotulo="Outros adicionais"
              inputMode="numeric"
              {...textoMoeda('outros_adicionais')}
              erro={erro('outros_adicionais')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Prêmio total</p>
              <p className="bg-muted rounded-campo flex min-h-11 items-center px-4 text-base font-semibold tabular-nums">
                {formatarMoeda(premioTotal(valoresNum))}
              </p>
            </div>
            <CampoSelecao
              nome="forma_pagamento"
              rotulo="Forma de pagamento"
              defaultValue={inicial.forma_pagamento ?? ''}
            >
              <option value="">Não informada</option>
              {Object.entries(FORMAS_PAGAMENTO).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </CampoSelecao>
            <Campo
              nome="qtd_parcelas"
              rotulo="Parcelas"
              inputMode="numeric"
              defaultValue={String(inicial.qtd_parcelas ?? 1)}
              erro={erro('qtd_parcelas')}
            />
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Comissão (receita da corretora)</h2>
            {buscandoRegra && (
              <Loader2
                className="text-muted-foreground size-4 animate-spin"
                aria-label="Buscando a regra"
              />
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo
              nome="percentual_comissao"
              rotulo="Comissão da seguradora (% do líquido)"
              inputMode="decimal"
              value={percComissao}
              onChange={(e) => setPercComissao(e.target.value)}
              erro={erro('percentual_comissao')}
            />
            <CampoSelecao
              nome="parceiro_id"
              rotulo="Parceiro"
              value={parceiroId}
              onChange={(e) => setParceiroId(e.target.value)}
            >
              <option value="">Nenhum</option>
              {opcoes.parceiros.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </CampoSelecao>
            <Campo
              nome="percentual_parceiro"
              rotulo="Parte do parceiro (% da comissão)"
              inputMode="decimal"
              value={percParceiro}
              onChange={(e) => setPercParceiro(e.target.value)}
              erro={erro('percentual_parceiro')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoSelecao
              nome="comissao_recebimento"
              rotulo="Como a comissão chega"
              defaultValue={inicial.comissao_recebimento ?? 'via_uniforte'}
            >
              {Object.entries(RECEBIMENTO_COMISSAO).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </CampoSelecao>
            <CampoSelecao
              nome="comissao_pagamento"
              rotulo="Quando a seguradora paga"
              defaultValue={inicial.comissao_pagamento ?? 'a_vista'}
            >
              {Object.entries(PAGAMENTO_COMISSAO).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </CampoSelecao>
          </div>

          <input type="hidden" name="corretores" value={JSON.stringify(listaCorretores)} />
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Corretores (% da comissão)</p>
              <Button
                type="button"
                size="sm"
                variant="secundario"
                disabled={corretores.length >= opcoes.corretores.length}
                onClick={() => {
                  const usados = new Set(corretores.map((c) => c.corretor_id))
                  const livre = opcoes.corretores.find((c) => !usados.has(c.id))
                  setCorretores((a) => [
                    ...a,
                    { chave: Date.now(), corretor_id: livre?.id ?? '', percentual: '' },
                  ])
                }}
              >
                <Plus aria-hidden /> Adicionar corretor
              </Button>
            </div>
            {corretores.map((c, i) => (
              <div key={c.chave} className="flex items-end gap-2">
                <div className="flex-1">
                  <CampoSelecao
                    nome={`corretor_${i}`}
                    rotulo={`Corretor ${i + 1}`}
                    value={c.corretor_id}
                    onChange={(e) =>
                      setCorretores((a) =>
                        a.map((x) =>
                          x.chave === c.chave ? { ...x, corretor_id: e.target.value } : x,
                        ),
                      )
                    }
                  >
                    <option value="">Escolha…</option>
                    {opcoes.corretores.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nome}
                      </option>
                    ))}
                  </CampoSelecao>
                </div>
                <div className="w-24">
                  <Campo
                    nome={`pct_${i}`}
                    rotulo="%"
                    inputMode="decimal"
                    value={c.percentual}
                    onChange={(e) =>
                      setCorretores((a) =>
                        a.map((x) =>
                          x.chave === c.chave ? { ...x, percentual: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </div>
                <Button
                  type="button"
                  variant="fantasma"
                  size="sm"
                  className="mb-0.5 min-h-11"
                  aria-label={`Tirar corretor ${i + 1}`}
                  disabled={corretores.length === 1}
                  onClick={() => setCorretores((a) => a.filter((x) => x.chave !== c.chave))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            {somaDivisao !== 100 && (
              <Alert tom="atencao">
                Parceiro + corretores somam {pct(somaDivisao)}%. O total precisa ser 100%.
              </Alert>
            )}
            {erro('corretores') && <p className="text-status-erro text-sm">{erro('corretores')}</p>}
          </div>

          <dl className="rounded-cartao border-border space-y-1.5 border p-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt>
                Comissão total ({pct(num(percComissao) ?? 0)}% de{' '}
                {formatarMoeda(valoresNum.premio_liquido)})
              </dt>
              <dd className="font-semibold whitespace-nowrap tabular-nums">
                {formatarMoeda(divisao.total)}
              </dd>
            </div>
            <div className="text-muted-foreground flex justify-between gap-4">
              <dt>
                {opcoes.parceiros.find((p) => p.id === parceiroId)?.nome ?? 'Parceiro'} (
                {pct(nParceiro)}%)
              </dt>
              <dd className="whitespace-nowrap tabular-nums">{formatarMoeda(divisao.parceiro)}</dd>
            </div>
            {divisao.corretores.map((c, i) => (
              <div
                key={`${c.id}-${i}`}
                className="text-muted-foreground flex justify-between gap-4"
              >
                <dt>
                  {nomeCorretor.get(c.id) ?? 'Corretor'} ({pct(listaCorretores[i]?.percentual)}%)
                </dt>
                <dd className="whitespace-nowrap tabular-nums">{formatarMoeda(c.valor)}</dd>
              </div>
            ))}
          </dl>
          <p className="text-muted-foreground text-xs">
            A comissão é calculada sobre o prêmio líquido, nunca sobre o IOF.
          </p>
        </Card>

        <Card className="space-y-1.5 p-5">
          <Label htmlFor="observacoes">Observações</Label>
          <Textarea
            id="observacoes"
            name="observacoes"
            defaultValue={inicial.observacoes ?? ''}
            rows={3}
          />
        </Card>
      </div>

      <div className="bg-background/95 border-border sticky bottom-0 -mx-4 flex flex-col-reverse gap-2 border-t px-4 py-3 backdrop-blur sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="fantasma"
          onClick={() => (etapa > 0 ? setEtapa(etapa - 1) : router.back())}
        >
          {etapa > 0 ? 'Voltar' : 'Cancelar'}
        </Button>
        {etapa < ETAPAS.length - 1 ? (
          // key diferente: o botão "Continuar" e o "Salvar" são elementos distintos, para o mesmo
          // clique não acabar enviando o formulário quando a última etapa aparece.
          <Button key="continuar" type="button" onClick={avancar}>
            Continuar
          </Button>
        ) : (
          <Button key="salvar" type="submit" disabled={enviando}>
            {enviando ? 'Salvando…' : apoliceId ? 'Salvar alterações' : 'Salvar apólice'}
          </Button>
        )}
      </div>
    </form>
  )
}
