'use client'

import { useRouter } from 'next/navigation'
import { Building, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { CampoAtivo, CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { excluirCadastroCredito, salvarInstituicao, salvarProdutoFinanceiro } from '../acoes'
import {
  BASES_COMISSAO,
  BENS,
  MODALIDADES,
  RECEBIMENTO_CREDITO,
  TIPOS_INSTITUICAO,
} from '../esquemas'

export type Instituicao = {
  id: string
  nome: string
  tipo: string
  cnpj: string | null
  site: string | null
  portal: string | null
  contato_nome: string | null
  contato_telefone: string | null
  contato_email: string | null
  ativa: boolean
  observacoes: string | null
}
export type ProdutoFin = {
  id: string
  instituicao_id: string
  nome: string
  modalidade: string
  bem: string | null
  base_comissao: string
  percentual_comissao: number | null
  meses_comissao: number
  recebimento: string
  ativo: boolean
  observacoes: string | null
}

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v).replace('.', ',')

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

function CamposInstituicao({ i, e }: { i?: Instituicao; e: Record<string, string> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Campo nome="nome" rotulo="Nome" defaultValue={i?.nome} erro={e.nome} />
      </div>
      <CampoSelecao nome="tipo" rotulo="Tipo" defaultValue={i?.tipo ?? 'banco'} erro={e.tipo}>
        {Object.entries(TIPOS_INSTITUICAO).map(([k, r]) => (
          <option key={k} value={k}>
            {r}
          </option>
        ))}
      </CampoSelecao>
      <Campo nome="cnpj" rotulo="CNPJ" defaultValue={i?.cnpj ?? ''} erro={e.cnpj} />
      <Campo nome="site" rotulo="Site" defaultValue={i?.site ?? ''} erro={e.site} />
      <Campo
        nome="portal"
        rotulo="Portal do parceiro"
        defaultValue={i?.portal ?? ''}
        erro={e.portal}
      />
      <Campo
        nome="contato_nome"
        rotulo="Contato"
        defaultValue={i?.contato_nome ?? ''}
        erro={e.contato_nome}
      />
      <Campo
        nome="contato_telefone"
        rotulo="Telefone"
        defaultValue={i?.contato_telefone ?? ''}
        erro={e.contato_telefone}
      />
      <div className="sm:col-span-2">
        <Campo
          nome="contato_email"
          rotulo="E-mail"
          type="email"
          defaultValue={i?.contato_email ?? ''}
          erro={e.contato_email}
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="observacoes">Observações</Label>
        <Textarea
          id="observacoes"
          name="observacoes"
          rows={2}
          defaultValue={i?.observacoes ?? ''}
        />
      </div>
      <CampoAtivo nome="ativa" rotulo="Ativa" marcado={i?.ativa ?? true} />
    </div>
  )
}

function CamposProduto({
  p,
  instituicoes,
  e,
}: {
  p?: ProdutoFin
  instituicoes: Instituicao[]
  e: Record<string, string>
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <CampoSelecao
        nome="instituicao_id"
        rotulo="Instituição"
        defaultValue={p?.instituicao_id ?? ''}
        erro={e.instituicao_id}
      >
        <option value="">Escolha…</option>
        {instituicoes.map((i) => (
          <option key={i.id} value={i.id}>
            {i.nome}
          </option>
        ))}
      </CampoSelecao>
      <Campo
        nome="nome"
        rotulo="Nome do produto"
        defaultValue={p?.nome}
        erro={e.nome}
        placeholder="Ex.: Consórcio Imóvel"
      />
      <CampoSelecao
        nome="modalidade"
        rotulo="Modalidade"
        defaultValue={p?.modalidade ?? 'consorcio'}
        erro={e.modalidade}
      >
        {Object.entries(MODALIDADES).map(([k, r]) => (
          <option key={k} value={k}>
            {r}
          </option>
        ))}
      </CampoSelecao>
      <CampoSelecao nome="bem" rotulo="Bem" defaultValue={p?.bem ?? ''} erro={e.bem}>
        <option value="">—</option>
        {Object.entries(BENS).map(([k, r]) => (
          <option key={k} value={k}>
            {r}
          </option>
        ))}
      </CampoSelecao>
      <CampoSelecao
        nome="base_comissao"
        rotulo="Comissão calculada"
        defaultValue={p?.base_comissao ?? 'carta'}
        erro={e.base_comissao}
      >
        {Object.entries(BASES_COMISSAO).map(([k, r]) => (
          <option key={k} value={k}>
            {r}
          </option>
        ))}
      </CampoSelecao>
      <Campo
        nome="percentual_comissao"
        rotulo="Comissão (%)"
        inputMode="decimal"
        defaultValue={pct(p?.percentual_comissao)}
        erro={e.percentual_comissao}
        placeholder="Ex.: 3 ou 0,75"
      />
      <Campo
        nome="meses_comissao"
        rotulo="Paga em quantos meses"
        inputMode="numeric"
        defaultValue={p?.meses_comissao ?? 1}
        erro={e.meses_comissao}
      />
      <CampoSelecao
        nome="recebimento"
        rotulo="Como a comissão chega"
        defaultValue={p?.recebimento ?? 'via_uniforte'}
        erro={e.recebimento}
      >
        {Object.entries(RECEBIMENTO_CREDITO).map(([k, r]) => (
          <option key={k} value={k}>
            {r}
          </option>
        ))}
      </CampoSelecao>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="observacoes">Observações</Label>
        <Textarea
          id="observacoes"
          name="observacoes"
          rows={2}
          defaultValue={p?.observacoes ?? ''}
        />
      </div>
      <CampoAtivo marcado={p?.ativo ?? true} />
    </div>
  )
}

export function CadastrosCredito({
  instituicoes,
  produtos,
  ehAdmin,
}: {
  instituicoes: Instituicao[]
  produtos: ProdutoFin[]
  ehAdmin: boolean
}) {
  const router = useRouter()
  const excluir = async (
    tabela: 'instituicoes_financeiras' | 'produtos_financeiros',
    id: string,
  ) => {
    const r = await excluirCadastroCredito(tabela, id)
    if (r.erro) toast.error(r.erro)
    else {
      toast.success('Excluído.')
      router.refresh()
    }
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="titulo-instituicoes" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="titulo-instituicoes" className="font-semibold">
            Instituições ({instituicoes.length})
          </h2>
          <DialogoFormulario
            titulo="Nova instituição"
            descricao="Administradora de consórcio, banco, financeira ou fintech."
            mensagemOk="Instituição cadastrada."
            acao={salvarInstituicao.bind(null, null)}
            gatilho={
              <Button size="sm">
                <Plus aria-hidden /> Nova instituição
              </Button>
            }
          >
            {(estado) => <CamposInstituicao e={estado.campos ?? {}} />}
          </DialogoFormulario>
        </div>
        {instituicoes.length === 0 ? (
          <EstadoVazio
            icone={Building}
            titulo="Nenhuma instituição cadastrada"
            descricao="Cadastre as administradoras e bancos com que vocês trabalham; depois, os produtos de cada uma."
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {instituicoes.map((i) => (
              <Card key={i.id} className="space-y-1 p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{i.nome}</p>
                    <p className="text-muted-foreground text-xs">
                      {TIPOS_INSTITUICAO[i.tipo as keyof typeof TIPOS_INSTITUICAO] ?? i.tipo} ·{' '}
                      {produtos.filter((p) => p.instituicao_id === i.id).length} produto(s)
                    </p>
                  </div>
                  {!i.ativa && <Badge>Inativa</Badge>}
                  <DialogoFormulario
                    titulo="Editar instituição"
                    mensagemOk="Alterações salvas."
                    acao={salvarInstituicao.bind(null, i.id)}
                    gatilho={
                      <Button size="sm" variant="fantasma" aria-label={`Editar ${i.nome}`}>
                        <Pencil aria-hidden />
                      </Button>
                    }
                  >
                    {(estado) => <CamposInstituicao i={i} e={estado.campos ?? {}} />}
                  </DialogoFormulario>
                  {ehAdmin && (
                    <ConfirmarAcao
                      titulo={`Excluir ${i.nome}?`}
                      descricao="Só é possível excluir se não houver produtos. Para parar de usar, desative."
                      textoConfirmar="Excluir instituição"
                      gatilho={
                        <Button size="sm" variant="fantasma" aria-label={`Excluir ${i.nome}`}>
                          <Trash2 aria-hidden />
                        </Button>
                      }
                      aoConfirmar={() => excluir('instituicoes_financeiras', i.id)}
                    />
                  )}
                </div>
                {(i.contato_nome || i.contato_telefone) && (
                  <p className="text-sm">
                    {[i.contato_nome, i.contato_telefone].filter(Boolean).join(' · ')}
                  </p>
                )}
                {i.portal && (
                  <a
                    href={i.portal}
                    target="_blank"
                    rel="noreferrer"
                    className="text-azul-violeta text-sm hover:underline"
                  >
                    Abrir portal
                  </a>
                )}
              </Card>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-produtos" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="titulo-produtos" className="font-semibold">
            Produtos ({produtos.length})
          </h2>
          {instituicoes.length > 0 && (
            <DialogoFormulario
              titulo="Novo produto"
              descricao="A regra de comissão vem para cada operação e pode ser ajustada nela."
              mensagemOk="Produto cadastrado."
              acao={salvarProdutoFinanceiro.bind(null, null)}
              gatilho={
                <Button size="sm">
                  <Plus aria-hidden /> Novo produto
                </Button>
              }
            >
              {(estado) => <CamposProduto instituicoes={instituicoes} e={estado.campos ?? {}} />}
            </DialogoFormulario>
          )}
        </div>
        {produtos.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum produto cadastrado"
            descricao="Ex.: Consórcio Imóvel (3% sobre a carta, em 3 meses)."
          />
        ) : (
          <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
            {produtos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {p.nome}{' '}
                    <span className="text-muted-foreground font-normal">
                      · {instituicoes.find((i) => i.id === p.instituicao_id)?.nome}
                    </span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {MODALIDADES[p.modalidade as keyof typeof MODALIDADES] ?? p.modalidade} ·
                    comissão{' '}
                    {p.percentual_comissao !== null ? `${pct(p.percentual_comissao)}%` : 'sem %'}{' '}
                    {p.base_comissao === 'carta' ? 'sobre a carta' : 'sobre o liberado'}
                    {p.meses_comissao > 1 ? ` em ${p.meses_comissao} meses` : ''} ·{' '}
                    {RECEBIMENTO_CREDITO[p.recebimento as keyof typeof RECEBIMENTO_CREDITO]}
                  </p>
                </div>
                {!p.ativo && <Badge>Inativo</Badge>}
                <DialogoFormulario
                  titulo="Editar produto"
                  mensagemOk="Alterações salvas."
                  acao={salvarProdutoFinanceiro.bind(null, p.id)}
                  gatilho={
                    <Button size="sm" variant="fantasma" aria-label={`Editar ${p.nome}`}>
                      <Pencil aria-hidden />
                    </Button>
                  }
                >
                  {(estado) => (
                    <CamposProduto p={p} instituicoes={instituicoes} e={estado.campos ?? {}} />
                  )}
                </DialogoFormulario>
                {ehAdmin && (
                  <ConfirmarAcao
                    titulo={`Excluir ${p.nome}?`}
                    descricao="Só é possível excluir se não houver operações. Para parar de usar, desative."
                    textoConfirmar="Excluir produto"
                    gatilho={
                      <Button size="sm" variant="fantasma" aria-label={`Excluir ${p.nome}`}>
                        <Trash2 aria-hidden />
                      </Button>
                    }
                    aoConfirmar={() => excluir('produtos_financeiros', p.id)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
