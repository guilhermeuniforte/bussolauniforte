'use client'

import { useState, useTransition } from 'react'
import { Pencil, Plus, Trash2, Users } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import { mascaraMoeda } from '@/lib/br/mascaras'
import { formatarMoeda } from '@/lib/formatadores'
import type { RegraComissao } from '@/lib/supabase/database.types'
import { consultarRegra, type RegraAplicavel } from '../acoes'
import { calcularDivisao, dividirIgualmente, somaPercentuais } from '../comissao'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, CampoSelecao, DialogoCadastro } from './dialogo-cadastro'
import type { Opcao } from './produtos'

export type ProdutoOpcao = Opcao & { seguradora_id: string; seguradora: string; ramos: Opcao[] }

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v).replace('.', ',')
const mostrarPct = (v: number | null | undefined) =>
  v === null || v === undefined ? 'em branco' : `${pct(v)}%`

type RegraLista = RegraComissao & {
  produto: string | null
  seguradora: string | null
  ramo: string | null
  parceiro: string | null
}

/** Produto (opcional), seguradora e ramo da regra. Com produto, a seguradora vem dele e os ramos são os do produto. */
function EscopoRegra({
  regra,
  erros,
  seguradoras,
  ramos,
  produtos,
}: {
  regra?: RegraLista
  erros?: Record<string, string>
  seguradoras: Opcao[]
  ramos: Opcao[]
  produtos: ProdutoOpcao[]
}) {
  const [produtoId, setProdutoId] = useState(regra?.produto_id ?? '')
  const produto = produtos.find((p) => p.id === produtoId)
  return (
    <>
      <CampoSelecao
        nome="produto_id"
        rotulo="Produto (opcional)"
        value={produtoId}
        onChange={(e) => setProdutoId(e.target.value)}
        erro={erros?.produto_id}
      >
        <option value="">Nenhum (vale por seguradora/ramo)</option>
        {produtos.map((p) => (
          <option key={p.id} value={p.id}>
            {p.seguradora} · {p.nome}
          </option>
        ))}
      </CampoSelecao>
      <div className="grid gap-4 sm:grid-cols-2">
        {produto ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Seguradora</p>
            <p className="rounded-campo border-border bg-muted flex min-h-11 items-center border px-4 text-sm">
              {produto.seguradora}
            </p>
          </div>
        ) : (
          <CampoSelecao
            nome="seguradora_id"
            rotulo="Seguradora"
            defaultValue={regra?.seguradora_id ?? ''}
            erro={erros?.seguradora_id}
          >
            <option value="">Todas</option>
            {seguradoras.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </CampoSelecao>
        )}
        <CampoSelecao
          key={produtoId}
          nome="ramo_id"
          rotulo="Ramo"
          defaultValue={
            produto && !produto.ramos.some((r) => r.id === regra?.ramo_id)
              ? ''
              : (regra?.ramo_id ?? '')
          }
          erro={erros?.ramo_id}
        >
          <option value="">{produto ? 'Todos os ramos do produto' : 'Todos'}</option>
          {(produto ? produto.ramos : ramos).map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </CampoSelecao>
      </div>
    </>
  )
}

function FormularioRegra({
  regra,
  seguradoras,
  ramos,
  parceiros,
  produtos,
}: {
  regra?: RegraLista
  seguradoras: Opcao[]
  ramos: Opcao[]
  parceiros: Opcao[]
  produtos: ProdutoOpcao[]
}) {
  return (
    <DialogoCadastro
      entidade="regras_comissao"
      id={regra?.id}
      titulo={regra ? 'Editar regra' : 'Nova regra de comissão'}
      descricao="Deixe produto, seguradora ou ramo em branco para valer para todos. Percentual em branco = ainda não definido."
      gatilho={
        regra ? (
          <Button size="sm" variant="fantasma" aria-label="Editar regra">
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Nova regra
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <EscopoRegra
            regra={regra}
            erros={e.campos}
            seguradoras={seguradoras}
            ramos={ramos}
            produtos={produtos}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              nome="percentual_comissao"
              rotulo="Comissão da seguradora (%)"
              inputMode="decimal"
              placeholder="ex.: 25"
              defaultValue={pct(regra?.percentual_comissao)}
              erro={e.campos?.percentual_comissao}
            />
            <Campo
              nome="percentual_parceiro"
              rotulo="Parte do parceiro (%)"
              inputMode="decimal"
              placeholder="ex.: 40"
              defaultValue={pct(regra?.percentual_parceiro)}
              erro={e.campos?.percentual_parceiro}
            />
          </div>
          <CampoSelecao
            nome="parceiro_id"
            rotulo="Parceiro"
            defaultValue={regra?.parceiro_id ?? ''}
            erro={e.campos?.parceiro_id}
          >
            <option value="">Padrão (Uniforte)</option>
            {parceiros.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </CampoSelecao>
          <div className="space-y-1.5">
            <label htmlFor="observacoes" className="text-sm font-medium">
              Observações
            </label>
            <Textarea id="observacoes" name="observacoes" defaultValue={regra?.observacoes ?? ''} />
          </div>
          <CampoAtivo nome="ativa" rotulo="Ativa" marcado={regra?.ativa ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaRegras({
  regras,
  seguradoras,
  ramos,
  parceiros,
  produtos,
  podeEditar,
}: {
  regras: RegraLista[]
  seguradoras: Opcao[]
  ramos: Opcao[]
  parceiros: Opcao[]
  produtos: ProdutoOpcao[]
  podeEditar: boolean
}) {
  const colunas: ColunaTabela<RegraLista>[] = [
    { chave: 'produto', titulo: 'Produto', valor: (r) => r.produto ?? '—', ordenavel: true },
    {
      chave: 'seguradora',
      titulo: 'Seguradora',
      valor: (r) => r.seguradora ?? 'Todas',
      ordenavel: true,
    },
    { chave: 'ramo', titulo: 'Ramo', valor: (r) => r.ramo ?? 'Todos', ordenavel: true },
    {
      chave: 'comissao',
      titulo: 'Comissão',
      valor: (r) => mostrarPct(r.percentual_comissao),
      alinhar: 'direita',
    },
    {
      chave: 'parceiro',
      titulo: 'Parceiro',
      valor: (r) => `${r.parceiro ?? 'Uniforte'}: ${mostrarPct(r.percentual_parceiro)}`,
    },
    {
      chave: 'ativa',
      titulo: 'Situação',
      valor: (r) => (r.ativa ? 'Ativa' : 'Inativa'),
      celula: (r) => <Badge tom={r.ativa ? 'ok' : 'neutro'}>{r.ativa ? 'Ativa' : 'Inativa'}</Badge>,
    },
  ]
  if (podeEditar) {
    colunas.push({
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      celula: (r) => (
        <div className="flex gap-1">
          <FormularioRegra
            regra={r}
            seguradoras={seguradoras}
            ramos={ramos}
            parceiros={parceiros}
            produtos={produtos}
          />
          <BotaoExcluir
            entidade="regras_comissao"
            id={r.id}
            nome={[r.produto, r.seguradora ?? 'Todas', r.ramo ?? 'Todos']
              .filter(Boolean)
              .join(' · ')}
          />
        </div>
      ),
    })
  }
  return (
    <div className="space-y-4">
      <Alert tom="info">
        Vale a regra mais específica: produto + ramo, produto, seguradora + ramo, seguradora, ramo
        e, por último, a geral. Cada percentual é buscado separadamente, então uma regra pode
        definir só a comissão e herdar a parte do parceiro de outra.
      </Alert>
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioRegra
            seguradoras={seguradoras}
            ramos={ramos}
            parceiros={parceiros}
            produtos={produtos}
          />
        </div>
      )}
      <TabelaDados
        linhas={regras}
        colunas={colunas}
        chaveLinha={(r) => r.id}
        buscaPlaceholder="Buscar por seguradora ou ramo…"
        nomeArquivo="regras-comissao"
        vazio={
          <p className="text-muted-foreground py-8 text-center text-sm">
            Nenhuma regra ainda. Os percentuais ficam em branco e são preenchidos em cada venda até
            você cadastrar as regras.
          </p>
        }
      />
    </div>
  )
}

// ------------------------------------------------------------------------------------
// Simulador
// ------------------------------------------------------------------------------------
type LinhaCorretor = { chave: number; id: string; percentual: string }

const numero = (t: string) => {
  const n = Number(t.replace('%', '').replace(',', '.').trim())
  return t.trim() === '' || !Number.isFinite(n) ? null : n
}
const moedaParaNumero = (t: string) => Number(t.replace(/\D/g, '') || '0') / 100

export function SimuladorComissao({
  seguradoras,
  ramos,
  corretores,
  produtos = [],
}: {
  seguradoras: Opcao[]
  ramos: Opcao[]
  corretores: Opcao[]
  produtos?: ProdutoOpcao[]
}) {
  const [seguradoraId, setSeguradoraId] = useState('')
  const [produtoId, setProdutoId] = useState('')
  const [ramoId, setRamoId] = useState('')
  const [regra, setRegra] = useState<RegraAplicavel | null>(null)
  const [erroRegra, setErroRegra] = useState<string | null>(null)
  const [premio, setPremio] = useState('')
  const [percComissao, setPercComissao] = useState('')
  const [percParceiro, setPercParceiro] = useState('')
  const [linhas, setLinhas] = useState<LinhaCorretor[]>([
    { chave: 1, id: corretores[0]?.id ?? '', percentual: '100' },
  ])
  const [consultando, iniciar] = useTransition()

  const produtosDaSeguradora = produtos.filter((p) => p.seguradora_id === seguradoraId)
  const produto = produtos.find((p) => p.id === produtoId)
  const ramosDisponiveis = produto ? produto.ramos : ramos

  function buscarRegra(seg: string, ramo: string, prod: string) {
    setRegra(null)
    setErroRegra(null)
    if (!seg || !ramo) return
    iniciar(async () => {
      const r = await consultarRegra(seg, ramo, prod || null)
      if ('erro' in r) {
        setErroRegra(r.erro)
        return
      }
      setRegra(r)
      setPercComissao(pct(r.percentualComissao))
      setPercParceiro(pct(r.percentualParceiro))
    })
  }

  function adicionarCorretor() {
    const usados = new Set(linhas.map((l) => l.id))
    const livre = corretores.find((c) => !usados.has(c.id))
    setLinhas([...linhas, { chave: Date.now(), id: livre?.id ?? '', percentual: '' }])
  }

  function dividir() {
    const partes = dividirIgualmente(linhas.length)
    setLinhas(linhas.map((l, i) => ({ ...l, percentual: pct(partes[i]) })))
  }

  const valorPremio = moedaParaNumero(premio)
  const nComissao = numero(percComissao)
  const nParceiro = numero(percParceiro)
  const lista = linhas.map((l) => ({
    id: l.id,
    nome: corretores.find((c) => c.id === l.id)?.nome ?? 'Corretor',
    percentual: numero(l.percentual) ?? 0,
  }))
  const soma = somaPercentuais(lista)
  const repetido = new Set(linhas.map((l) => l.id)).size !== linhas.length
  const pronto =
    valorPremio > 0 &&
    nComissao !== null &&
    nParceiro !== null &&
    nComissao <= 100 &&
    nParceiro <= 100
  const resultado = pronto ? calcularDivisao(valorPremio, nComissao, nParceiro, lista) : null

  const origem = (valor: number | null | undefined) =>
    !regra
      ? null
      : valor === null || valor === undefined
        ? 'Sem regra cadastrada: preencha.'
        : 'Veio da regra cadastrada.'

  return (
    <Card className="space-y-6 p-5">
      <div>
        <h2 className="text-lg font-semibold">Simulador de comissão</h2>
        <p className="text-muted-foreground text-sm">
          Monte a divisão de uma venda: a parte da Uniforte e a de cada corretor. Nada é gravado
          aqui.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CampoSelecao
          nome="sim_seguradora"
          rotulo="Seguradora"
          value={seguradoraId}
          onChange={(e) => {
            setSeguradoraId(e.target.value)
            setProdutoId('')
            buscarRegra(e.target.value, ramoId, '')
          }}
        >
          <option value="">Escolha…</option>
          {seguradoras.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </CampoSelecao>
        <CampoSelecao
          nome="sim_produto"
          rotulo="Produto (opcional)"
          value={produtoId}
          disabled={!produtosDaSeguradora.length}
          onChange={(e) => {
            const novo = produtos.find((p) => p.id === e.target.value)
            const ramo =
              novo && !novo.ramos.some((r) => r.id === ramoId) ? (novo.ramos[0]?.id ?? '') : ramoId
            setProdutoId(e.target.value)
            setRamoId(ramo)
            buscarRegra(seguradoraId, ramo, e.target.value)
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
          nome="sim_ramo"
          rotulo="Ramo"
          value={ramoId}
          onChange={(e) => {
            setRamoId(e.target.value)
            buscarRegra(seguradoraId, e.target.value, produtoId)
          }}
        >
          <option value="">Escolha…</option>
          {ramosDisponiveis.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </CampoSelecao>
        <div className="space-y-1.5">
          <Label htmlFor="sim_premio">Prêmio líquido</Label>
          <Input
            id="sim_premio"
            inputMode="numeric"
            placeholder="R$ 0,00"
            value={premio}
            onChange={(e) => setPremio(mascaraMoeda(e.target.value))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sim_comissao">Comissão da seguradora (%)</Label>
          <Input
            id="sim_comissao"
            inputMode="decimal"
            value={percComissao}
            onChange={(e) => setPercComissao(e.target.value)}
          />
          {origem(regra?.percentualComissao) && (
            <p className="text-muted-foreground text-xs">{origem(regra?.percentualComissao)}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sim_parceiro">Parte da Uniforte (%)</Label>
          <Input
            id="sim_parceiro"
            inputMode="decimal"
            value={percParceiro}
            onChange={(e) => setPercParceiro(e.target.value)}
          />
          {origem(regra?.percentualParceiro) && (
            <p className="text-muted-foreground text-xs">{origem(regra?.percentualParceiro)}</p>
          )}
        </div>
      </div>
      {consultando && <p className="text-muted-foreground text-sm">Consultando a regra…</p>}
      {erroRegra && <Alert tom="erro">{erroRegra}</Alert>}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Corretores da venda</h3>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="contorno"
              size="sm"
              onClick={dividir}
              disabled={linhas.length < 2}
            >
              <Users aria-hidden /> Dividir igualmente
            </Button>
            <Button
              type="button"
              variant="secundario"
              size="sm"
              onClick={adicionarCorretor}
              disabled={linhas.length >= corretores.length}
            >
              <Plus aria-hidden /> Adicionar corretor
            </Button>
          </div>
        </div>
        <ul className="space-y-2">
          {linhas.map((l, i) => (
            <li key={l.chave} className="flex items-end gap-2">
              <div className="flex-1">
                <CampoSelecao
                  nome={`sim_corretor_${i}`}
                  rotulo={`Corretor ${i + 1}`}
                  value={l.id}
                  onChange={(e) =>
                    setLinhas(
                      linhas.map((x) => (x.chave === l.chave ? { ...x, id: e.target.value } : x)),
                    )
                  }
                >
                  <option value="">Escolha…</option>
                  {corretores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </CampoSelecao>
              </div>
              <div className="w-24 space-y-1.5">
                <Label htmlFor={`sim_pct_${i}`}>% da parte</Label>
                <Input
                  id={`sim_pct_${i}`}
                  inputMode="decimal"
                  value={l.percentual}
                  onChange={(e) =>
                    setLinhas(
                      linhas.map((x) =>
                        x.chave === l.chave ? { ...x, percentual: e.target.value } : x,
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
                aria-label={`Remover corretor ${i + 1}`}
                disabled={linhas.length === 1}
                onClick={() => setLinhas(linhas.filter((x) => x.chave !== l.chave))}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        {soma !== 100 && (
          <Alert tom="atencao">
            Os percentuais dos corretores somam {pct(soma)}%. O total precisa ser 100%.
          </Alert>
        )}
        {repetido && <Alert tom="atencao">O mesmo corretor aparece mais de uma vez.</Alert>}
      </div>

      {resultado ? (
        <div className="rounded-cartao border-border border p-4" aria-live="polite">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt>Comissão total ({pct(nComissao)}% do prêmio)</dt>
              <dd className="font-semibold whitespace-nowrap tabular-nums">
                {formatarMoeda(resultado.comissaoTotal)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Uniforte ({pct(nParceiro)}% da comissão)</dt>
              <dd className="whitespace-nowrap tabular-nums">
                {formatarMoeda(resultado.parceiro)}
              </dd>
            </div>
            <div className="border-border flex justify-between gap-4 border-t pt-2">
              <dt>Corretores ({pct(100 - (nParceiro ?? 0))}% da comissão)</dt>
              <dd className="whitespace-nowrap tabular-nums">
                {formatarMoeda(resultado.totalCorretores)}
              </dd>
            </div>
            {resultado.corretores.map((c, i) => (
              <div
                key={`${c.id}-${i}`}
                className="text-muted-foreground flex justify-between gap-4 pl-4"
              >
                <dt>
                  {c.nome} ({pct(c.percentual)}%)
                </dt>
                <dd className="whitespace-nowrap tabular-nums">{formatarMoeda(c.valor)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          Informe o prêmio líquido e os dois percentuais para ver os valores. Prêmio e comissão são
          valores separados: o prêmio é do cliente para a seguradora; a comissão é a receita da
          corretora.
        </p>
      )}
    </Card>
  )
}
