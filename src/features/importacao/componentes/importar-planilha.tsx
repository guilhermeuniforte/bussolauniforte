'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { formatarMoeda } from '@/lib/formatadores'
import {
  carregarContexto,
  encerrarImportacao,
  importarBloco,
  iniciarImportacao,
  type ResultadoBloco,
} from '../acoes'
import {
  chaveResolucao,
  conferir,
  type AjusteLinha,
  type ContextoImportacao,
  type LinhaConferida,
  type Pendencia,
  type Resolucoes,
  type SituacaoItem,
  type TipoDePara,
} from '../conferir'
import { TAMANHO_BLOCO, type LinhaRelatorio } from '../esquemas'
import { lerPlanilhaUniforte, type Celula, type LinhaPlanilha } from '../planilha'

const SITUACAO: Record<SituacaoItem, { rotulo: string; tom: TomStatus }> = {
  nova: { rotulo: 'Vai entrar', tom: 'ok' },
  existe: { rotulo: 'Já cadastrada', tom: 'neutro' },
  pendente: { rotulo: 'Precisa de você', tom: 'atencao' },
  fora: { rotulo: 'Fora', tom: 'neutro' },
}

const TIPO_PENDENCIA: Record<TipoDePara, string> = {
  seguradora: 'Seguradora',
  ramo: 'Classe → ramo',
  corretor: 'Corretor',
  instituicao: 'Administradora (consórcio)',
}

type Filtro = 'todas' | SituacaoItem | 'avisos'
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'pendente', rotulo: 'Precisam de você' },
  { valor: 'nova', rotulo: 'Vão entrar' },
  { valor: 'avisos', rotulo: 'Com avisos' },
  { valor: 'existe', rotulo: 'Já cadastradas' },
  { valor: 'fora', rotulo: 'Fora' },
]

const hoje = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

type Final = {
  ok: boolean
  erro?: string
  importadas: number
  puladas: number
  clientesNovos: number
  naoEntraram: LinhaRelatorio[]
}

export function ImportarPlanilha() {
  const router = useRouter()
  const entrada = useRef<HTMLInputElement>(null)
  const [etapa, setEtapa] = useState<'arquivo' | 'conferir' | 'gravando' | 'fim'>('arquivo')
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [arquivo, setArquivo] = useState('')
  const [linhas, setLinhas] = useState<LinhaPlanilha[]>([])
  const [ignoradas, setIgnoradas] = useState(0)
  const [ctx, setCtx] = useState<ContextoImportacao | null>(null)
  const [resolucoes, setResolucoes] = useState<Resolucoes>({})
  const [ajustes, setAjustes] = useState<Record<number, AjusteLinha | undefined>>({})
  const [vencidasPagas, setVencidasPagas] = useState(true)
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [limite, setLimite] = useState(100)
  const [progresso, setProgresso] = useState({ feito: 0, total: 0 })
  const [final, setFinal] = useState<Final | null>(null)

  const conferencia = useMemo(
    () => (ctx ? conferir(linhas, ctx, resolucoes, ajustes, hoje()) : null),
    [linhas, ctx, resolucoes, ajustes],
  )

  async function lerArquivo(f: File) {
    setErro(null)
    setLendo(true)
    try {
      if (!/\.xlsx$/i.test(f.name))
        throw new Error('Envie o arquivo .xlsx exportado do sistema da Uniforte.')
      if (f.size > 15 * 1024 * 1024) throw new Error('Arquivo grande demais (máx. 15 MB).')
      const { readSheet } = await import('read-excel-file/browser')
      const matriz = (await readSheet(f)) as Celula[][]
      const r = lerPlanilhaUniforte(matriz)
      if (!r.ok) throw new Error(r.erro)
      if (!r.linhas.length) throw new Error('Nenhuma apólice encontrada na planilha.')
      const resp = await carregarContexto({
        documentos: r.linhas.map((l) => l.cliente.documento).filter((d): d is string => !!d),
        emails: r.linhas.map((l) => l.cliente.email).filter((e): e is string => !!e),
        numeros: r.linhas.map((l) => l.numero),
      })
      if (!resp.ok) throw new Error(resp.erro)
      setArquivo(f.name)
      setLinhas(r.linhas)
      setIgnoradas(r.ignoradas)
      setCtx(resp.contexto)
      setResolucoes({})
      setAjustes({})
      setFiltro('todas')
      setEtapa('conferir')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível ler a planilha.')
    } finally {
      setLendo(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  // CEP e "sem e-mail" são do cliente: valem para todas as linhas dele. Carta e meses, só da linha.
  const ajustar = (linha: number, a: Partial<AjusteLinha>) =>
    setAjustes((atual) => {
      const novo = { ...atual, [linha]: { ...atual[linha], ...a } }
      if ('cep' in a || 'semEmail' in a) {
        const origem = linhas.find((l) => l.linha === linha)
        const chave = (l: LinhaPlanilha) => l.cliente.documento ?? l.cliente.nome.toUpperCase()
        for (const l of linhas) {
          if (origem && l.linha !== linha && chave(l) === chave(origem)) {
            novo[l.linha] = {
              ...novo[l.linha],
              ...('cep' in a ? { cep: a.cep } : {}),
              ...('semEmail' in a ? { semEmail: a.semEmail } : {}),
            }
          }
        }
      }
      return novo
    })

  async function gravar() {
    if (!conferencia || !ctx) return
    const itens = conferencia.linhas.filter((l) => l.item).map((l) => l.item!)
    setEtapa('gravando')
    setProgresso({ feito: 0, total: itens.length })

    // Correspondências escolhidas (ou sugeridas) viram de-para para as próximas planilhas.
    const dePara = conferencia.pendencias.flatMap((p) => {
      const r = resolucaoAtual(p)
      if (!r) return []
      return [
        {
          tipo: p.tipo,
          origem: p.origem,
          acao: r.acao,
          destino_id: r.acao === 'mapear' ? r.destino_id : null,
        },
      ]
    })
    const opcoes = { vencidas_pagas: vencidasPagas }
    const aberto = await iniciarImportacao({ arquivo: arquivo.slice(0, 200), opcoes, dePara })
    if (!aberto.ok) {
      setFinal({
        ok: false,
        erro: aberto.erro,
        importadas: 0,
        puladas: 0,
        clientesNovos: 0,
        naoEntraram: [],
      })
      setEtapa('fim')
      return
    }

    const resultados = new Map<number, ResultadoBloco>()
    let falha: string | null = null
    for (let i = 0; i < itens.length; i += TAMANHO_BLOCO) {
      const r = await importarBloco({
        importacaoId: aberto.id,
        itens: itens.slice(i, i + TAMANHO_BLOCO),
        opcoes,
      })
      if (!r.ok) {
        falha = r.erro
        break
      }
      r.resultados.forEach((x) => resultados.set(x.linha, x))
      setProgresso({ feito: Math.min(itens.length, i + TAMANHO_BLOCO), total: itens.length })
    }

    const relatorio: LinhaRelatorio[] = conferencia.linhas.map((l) => {
      const r = resultados.get(l.linha)
      const situacao: LinhaRelatorio['situacao'] = r
        ? r.situacao
        : l.situacao === 'existe'
          ? 'pulada'
          : l.situacao === 'nova'
            ? 'pendente'
            : l.situacao
      return {
        linha: l.linha,
        cliente: l.cliente.slice(0, 200),
        numero: l.numero.slice(0, 60),
        situacao,
        motivo: (r?.motivo ?? (l.motivos.join(' ') || null))?.slice(0, 500) ?? null,
      }
    })
    const lista = [...resultados.values()]
    const totais = {
      importadas: lista.filter((x) => x.situacao === 'importada').length,
      puladas: relatorio.filter((x) => x.situacao === 'pulada').length,
      pendentes: relatorio.filter((x) => x.situacao === 'pendente').length,
      fora: relatorio.filter((x) => x.situacao === 'fora').length,
      clientes_novos: lista.filter((x) => x.situacao === 'importada' && x.cliente === 'novo')
        .length,
      linhas: relatorio.length,
    }
    const fim = await encerrarImportacao({
      importacaoId: aberto.id,
      ok: !falha,
      erro: falha,
      totais,
      relatorio,
    })
    setFinal({
      ok: !falha && fim.ok,
      erro: falha ? `${falha} Nada foi gravado (o que já tinha entrado foi desfeito).` : fim.erro,
      importadas: falha ? 0 : totais.importadas,
      puladas: totais.puladas,
      clientesNovos: falha ? 0 : totais.clientes_novos,
      naoEntraram: relatorio.filter((x) => x.situacao !== 'importada'),
    })
    setEtapa('fim')
    router.refresh()
  }

  function resolucaoAtual(p: Pendencia) {
    if (!conferencia) return null
    const escolhida = resolucoes[chaveResolucao(p.tipo, p.origem)]
    if (escolhida) return escolhida
    const salvo = ctx?.dePara.find((d) => d.tipo === p.tipo && d.origem === p.origem)
    if (salvo?.acao === 'parceiro') return { acao: 'parceiro' as const }
    if (salvo?.destino_id) return { acao: 'mapear' as const, destino_id: salvo.destino_id }
    return p.sugestao ? { acao: 'mapear' as const, destino_id: p.sugestao } : null
  }

  // --------------------------------------------------------------------------------
  if (etapa === 'arquivo') {
    return (
      <Card className="space-y-4 p-6">
        <div className="flex items-start gap-4">
          <span className="bg-muted text-estrutura flex size-11 shrink-0 items-center justify-center rounded-full">
            <FileSpreadsheet className="size-5" aria-hidden />
          </span>
          <div className="space-y-1">
            <h2 className="font-medium">Planilha do sistema da Uniforte</h2>
            <p className="text-muted-foreground text-sm">
              Exporte a relação de apólices (uma linha por apólice) e escolha o arquivo .xlsx. A
              leitura é feita aqui no seu aparelho: o arquivo não é guardado. Antes de gravar, você
              confere tudo.
            </p>
          </div>
        </div>
        {erro && <Alert tom="erro">{erro}</Alert>}
        <input
          ref={entrada}
          id="arquivo-planilha"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void lerArquivo(f)
          }}
        />
        <Button onClick={() => entrada.current?.click()} disabled={lendo}>
          <Upload aria-hidden />
          {lendo ? 'Lendo a planilha…' : 'Escolher planilha'}
        </Button>
      </Card>
    )
  }

  if (etapa === 'gravando') {
    const pct = progresso.total ? Math.round((progresso.feito / progresso.total) * 100) : 0
    return (
      <Card className="space-y-3 p-6" aria-live="polite">
        <p className="font-medium">Gravando… não feche esta tela.</p>
        <div
          className="bg-muted h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso da importação"
        >
          <div className="bg-primary h-full transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-muted-foreground text-sm">
          {progresso.feito} de {progresso.total} linhas
        </p>
      </Card>
    )
  }

  if (etapa === 'fim' && final) {
    return (
      <Card className="space-y-4 p-6">
        {final.ok ? (
          <Alert tom="sucesso">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-4" aria-hidden /> Importação concluída.
            </span>
          </Alert>
        ) : (
          <Alert tom="erro">{final.erro ?? 'A importação não foi concluída.'}</Alert>
        )}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Numero rotulo="Linhas gravadas" valor={final.importadas} />
          <Numero rotulo="Clientes novos" valor={final.clientesNovos} />
          <Numero rotulo="Não entraram" valor={final.naoEntraram.length} />
        </dl>
        {final.naoEntraram.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">O que não entrou</h3>
            <ul className="divide-border border-border rounded-campo divide-y border text-sm">
              {final.naoEntraram.slice(0, 200).map((l) => (
                <li key={l.linha} className="flex flex-wrap gap-x-3 px-3 py-2">
                  <span className="text-muted-foreground">Linha {l.linha}</span>
                  <span className="font-medium">{l.cliente}</span>
                  <span>{l.numero}</span>
                  <span className="text-muted-foreground w-full">{l.motivo ?? l.situacao}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button
          variant="contorno"
          onClick={() => {
            setFinal(null)
            setEtapa('arquivo')
          }}
        >
          Importar outra planilha
        </Button>
      </Card>
    )
  }

  if (!conferencia || !ctx) return null
  const { totais, pendencias } = conferencia
  const abertas = pendencias.filter((p) => !p.resolvida && p.bloqueia)
  const visiveis = conferencia.linhas.filter((l) =>
    filtro === 'todas' ? true : filtro === 'avisos' ? l.avisos.length > 0 : l.situacao === filtro,
  )

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-medium">{arquivo}</h2>
            <p className="text-muted-foreground text-sm">
              {linhas.length} apólices lidas
              {ignoradas ? ` · ${ignoradas} linhas em branco ou de totais ignoradas` : ''}
            </p>
          </div>
          <Button variant="contorno" size="sm" onClick={() => setEtapa('arquivo')}>
            Trocar planilha
          </Button>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Numero rotulo="Vão entrar" valor={totais.nova} />
          <Numero
            rotulo="Precisam de você"
            valor={totais.pendente}
            destaque={totais.pendente > 0}
          />
          <Numero rotulo="Já cadastradas" valor={totais.existe} />
          <Numero rotulo="Fora (status)" valor={totais.fora} />
          <Numero rotulo="Com avisos" valor={totais.avisos} />
        </dl>
      </Card>

      {pendencias.length > 0 && (
        <Card className="space-y-4 p-6">
          <div>
            <h2 className="font-medium">Nomes da planilha → cadastros da Bússola</h2>
            <p className="text-muted-foreground text-sm">
              Suas escolhas ficam guardadas e valem para as próximas planilhas.
              {abertas.length > 0 && ` Faltam ${abertas.length}.`}
            </p>
          </div>
          <ul className="space-y-3">
            {[...pendencias]
              .sort((a, b) => Number(a.resolvida) - Number(b.resolvida))
              .map((p) => (
                <LinhaPendencia
                  key={chaveResolucao(p.tipo, p.origem)}
                  p={p}
                  ctx={ctx}
                  valor={resolucaoAtual(p)}
                  aoMudar={(r) =>
                    setResolucoes((atual) => ({ ...atual, [chaveResolucao(p.tipo, p.origem)]: r }))
                  }
                />
              ))}
          </ul>
        </Card>
      )}

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar linhas">
          {FILTROS.map((f) => (
            <Button
              key={f.valor}
              size="sm"
              variant={filtro === f.valor ? 'secundario' : 'contorno'}
              aria-pressed={filtro === f.valor}
              onClick={() => {
                setFiltro(f.valor)
                setLimite(100)
              }}
            >
              {f.rotulo}
            </Button>
          ))}
        </div>
        {visiveis.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhuma linha neste filtro.</p>
        ) : (
          <ul className="divide-border border-border rounded-campo divide-y border">
            {visiveis.slice(0, limite).map((l) => (
              <LinhaItem
                key={l.linha}
                l={l}
                ajuste={ajustes[l.linha]}
                aoAjustar={(a) => ajustar(l.linha, a)}
              />
            ))}
          </ul>
        )}
        {visiveis.length > limite && (
          <Button variant="contorno" size="sm" onClick={() => setLimite((n) => n + 200)}>
            Mostrar mais ({visiveis.length - limite})
          </Button>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="accent-primary mt-0.5 size-4"
            checked={vencidasPagas}
            onChange={(e) => setVencidasPagas(e.target.checked)}
          />
          <span>
            <span className="font-medium">Considerar pagas as parcelas já vencidas</span> e
            recebidas as comissões de meses anteriores. Deixe marcado para apólices antigas, para
            não aparecerem como atrasadas no Financeiro.
          </span>
        </label>
        <ConfirmarAcao
          perigo={false}
          gatilho={
            <Button disabled={totais.nova === 0}>
              Importar {totais.nova} {totais.nova === 1 ? 'linha' : 'linhas'}
            </Button>
          }
          titulo="Gravar a importação?"
          descricao={[
            `${totais.nova} linhas serão gravadas (${totais.clientesNovos} clientes novos).`,
            totais.pendente ? `${totais.pendente} ainda precisam de você e ficarão de fora.` : '',
            'Se algo der errado no meio, nada fica gravado. Depois, dá para desfazer pelo histórico.',
          ]
            .filter(Boolean)
            .join(' ')}
          textoConfirmar="Importar"
          aoConfirmar={gravar}
        />
      </Card>
    </div>
  )
}

function Numero({
  rotulo,
  valor,
  destaque,
}: {
  rotulo: string
  valor: number
  destaque?: boolean
}) {
  return (
    <div className="rounded-campo border-border border p-3">
      <dt className="text-muted-foreground text-xs">{rotulo}</dt>
      <dd className={`text-xl font-semibold ${destaque ? 'text-status-atencao' : ''}`}>{valor}</dd>
    </div>
  )
}

function LinhaPendencia({
  p,
  ctx,
  valor,
  aoMudar,
}: {
  p: Pendencia
  ctx: ContextoImportacao
  valor: { acao: 'mapear'; destino_id: string } | { acao: 'parceiro' } | null
  aoMudar: (r: { acao: 'mapear'; destino_id: string } | { acao: 'parceiro' } | undefined) => void
}) {
  const opcoes =
    p.tipo === 'seguradora'
      ? ctx.seguradoras
      : p.tipo === 'ramo'
        ? ctx.ramos
        : p.tipo === 'corretor'
          ? ctx.corretores
          : ctx.instituicoes
  const id = `pend-${p.tipo}-${p.origem}`.replace(/[^a-zA-Z0-9-]/g, '-')
  const atual = valor?.acao === 'parceiro' ? '__parceiro' : (valor?.destino_id ?? '')
  const vazio = p.tipo === 'instituicao' ? `Cadastrar nova: ${p.origem}` : 'Escolha…'
  return (
    <li className="grid gap-2 sm:grid-cols-[1fr_1fr] sm:items-center">
      <div>
        <Label htmlFor={id} className="font-medium">
          {p.origem}
        </Label>
        <p className="text-muted-foreground text-xs">
          {TIPO_PENDENCIA[p.tipo]} · {p.linhas.length} {p.linhas.length === 1 ? 'linha' : 'linhas'}
          {!valor && p.bloqueia && (
            <span className="text-status-atencao ml-2 inline-flex items-center gap-1">
              <AlertTriangle className="size-3" aria-hidden /> escolha
            </span>
          )}
        </p>
      </div>
      <Select
        id={id}
        value={atual}
        onChange={(e) => {
          const v = e.target.value
          aoMudar(
            v === ''
              ? undefined
              : v === '__parceiro'
                ? { acao: 'parceiro' }
                : { acao: 'mapear', destino_id: v },
          )
        }}
      >
        <option value="">{vazio}</option>
        {p.tipo === 'corretor' && (
          <option value="__parceiro">Sem usuário: parte vai para a Uniforte</option>
        )}
        {opcoes.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nome}
          </option>
        ))}
      </Select>
    </li>
  )
}

function LinhaItem({
  l,
  ajuste,
  aoAjustar,
}: {
  l: LinhaConferida
  ajuste: AjusteLinha | undefined
  aoAjustar: (a: Partial<AjusteLinha>) => void
}) {
  const s = SITUACAO[l.situacao]
  const precisaControle = l.consorcio || l.emailDuplicado || l.cepSuspeito
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-muted-foreground text-xs">Linha {l.linha}</span>
        <span className="font-medium">{l.cliente}</span>
        <Badge tom={s.tom}>{s.rotulo}</Badge>
        {l.situacao !== 'fora' && l.clienteNovo && l.situacao === 'nova' && (
          <Badge tom="destaque">Cliente novo</Badge>
        )}
      </div>
      <p className="text-muted-foreground text-sm">
        {l.numero} · {l.seguradora} · {l.ramo}
        {!l.consorcio && l.premioTotal > 0 && ` · ${formatarMoeda(l.premioTotal)}`}
      </p>
      {l.motivos.length > 0 && l.situacao !== 'existe' && (
        <ul className="text-status-atencao text-sm">
          {l.motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {l.avisos.length > 0 && (
        <ul className="text-muted-foreground text-sm">
          {l.avisos.map((m) => (
            <li key={m}>⚠ {m}</li>
          ))}
        </ul>
      )}
      {precisaControle && l.situacao !== 'existe' && l.situacao !== 'fora' && (
        <div className="flex flex-wrap items-end gap-3">
          {l.consorcio && (
            <>
              <div className="space-y-1">
                <Label htmlFor={`carta-${l.linha}`} className="text-xs">
                  Valor da carta (R$)
                </Label>
                <Input
                  id={`carta-${l.linha}`}
                  inputMode="decimal"
                  className="w-40"
                  defaultValue={
                    ajuste?.valorCarta ? String(ajuste.valorCarta).replace('.', ',') : ''
                  }
                  onBlur={(e) => {
                    const v = Number(e.target.value.replace(/\./g, '').replace(',', '.'))
                    aoAjustar({ valorCarta: Number.isFinite(v) && v > 0 ? v : undefined })
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`meses-${l.linha}`} className="text-xs">
                  Comissão paga em (meses)
                </Label>
                <Input
                  id={`meses-${l.linha}`}
                  inputMode="numeric"
                  className="w-28"
                  defaultValue={ajuste?.mesesComissao ?? ''}
                  placeholder={l.item?.consorcio ? String(l.item.consorcio.meses_comissao) : 'auto'}
                  onBlur={(e) => {
                    const v = Math.round(Number(e.target.value))
                    aoAjustar({ mesesComissao: v >= 1 && v <= 60 ? v : undefined })
                  }}
                />
              </div>
            </>
          )}
          {l.cepSuspeito || ajuste?.cep !== undefined ? (
            <div className="space-y-1">
              <Label htmlFor={`cep-${l.linha}`} className="text-xs">
                CEP correto
              </Label>
              <Input
                id={`cep-${l.linha}`}
                inputMode="numeric"
                className="w-32"
                defaultValue={ajuste?.cep ?? ''}
                placeholder="00000-000"
                onBlur={(e) => aoAjustar({ cep: e.target.value || undefined })}
              />
            </div>
          ) : null}
          {l.emailDuplicado && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-primary size-4"
                checked={l.semEmail}
                onChange={(e) => aoAjustar({ semEmail: e.target.checked })}
              />
              Importar sem e-mail
            </label>
          )}
        </div>
      )}
    </li>
  )
}
