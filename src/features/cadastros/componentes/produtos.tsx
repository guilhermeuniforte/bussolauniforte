'use client'

import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import type { Produto } from '@/lib/supabase/database.types'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, CampoSelecao, DialogoCadastro } from './dialogo-cadastro'

export type Opcao = { id: string; nome: string }
export type ProdutoLista = Produto & { seguradora: string; ramos: Opcao[] }

/** Ramos do produto como caixinhas de marcar (um ou vários). */
function CampoRamos({
  ramos,
  marcados,
  erro,
}: {
  ramos: Opcao[]
  marcados: string[]
  erro?: string
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Ramos que o produto abrange</legend>
      <div className="rounded-campo border-border grid max-h-64 gap-1 overflow-y-auto border p-2 sm:grid-cols-2">
        {ramos.map((r) => (
          <label
            key={r.id}
            className="hover:bg-muted flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm"
          >
            <input
              type="checkbox"
              name="ramos"
              value={r.id}
              defaultChecked={marcados.includes(r.id)}
              className="size-5 accent-[var(--menu-ativo)]"
            />
            {r.nome}
          </label>
        ))}
      </div>
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </fieldset>
  )
}

function FormularioProduto({
  produto,
  seguradoras,
  ramos,
}: {
  produto?: ProdutoLista
  seguradoras: Opcao[]
  ramos: Opcao[]
}) {
  return (
    <DialogoCadastro
      entidade="produtos"
      id={produto?.id}
      titulo={produto ? `Editar ${produto.nome}` : 'Novo produto'}
      descricao="Ex.: Allianz “Pequeno Transportador”, abrangendo RCTR-C e RC-DC."
      gatilho={
        produto ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${produto.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Novo produto
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <CampoSelecao
            nome="seguradora_id"
            rotulo="Seguradora"
            defaultValue={produto?.seguradora_id ?? ''}
            erro={e.campos?.seguradora_id}
          >
            <option value="" disabled>
              Escolha…
            </option>
            {seguradoras.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="nome"
            rotulo="Nome do produto"
            defaultValue={produto?.nome ?? ''}
            erro={e.campos?.nome}
          />
          <CampoRamos
            ramos={ramos}
            marcados={produto?.ramos.map((r) => r.id) ?? []}
            erro={e.campos?.ramos}
          />
          <div className="space-y-1.5">
            <label htmlFor="observacoes" className="text-sm font-medium">
              Observações
            </label>
            <Textarea
              id="observacoes"
              name="observacoes"
              defaultValue={produto?.observacoes ?? ''}
            />
          </div>
          <CampoAtivo marcado={produto?.ativo ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaProdutos({
  produtos,
  seguradoras,
  ramos,
  podeEditar,
}: {
  produtos: ProdutoLista[]
  seguradoras: Opcao[]
  ramos: Opcao[]
  podeEditar: boolean
}) {
  const colunas: ColunaTabela<ProdutoLista>[] = [
    { chave: 'seguradora', titulo: 'Seguradora', valor: (p) => p.seguradora, ordenavel: true },
    { chave: 'nome', titulo: 'Produto', valor: (p) => p.nome, ordenavel: true },
    { chave: 'ramos', titulo: 'Ramos', valor: (p) => p.ramos.map((r) => r.nome).join(', ') },
    {
      chave: 'ativo',
      titulo: 'Situação',
      valor: (p) => (p.ativo ? 'Ativo' : 'Inativo'),
      celula: (p) => <Badge tom={p.ativo ? 'ok' : 'neutro'}>{p.ativo ? 'Ativo' : 'Inativo'}</Badge>,
    },
  ]
  if (podeEditar) {
    colunas.push({
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      celula: (p) => (
        <div className="flex gap-1">
          <FormularioProduto produto={p} seguradoras={seguradoras} ramos={ramos} />
          <BotaoExcluir entidade="produtos" id={p.id} nome={`${p.seguradora} · ${p.nome}`} />
        </div>
      ),
    })
  }
  return (
    <div className="space-y-4">
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioProduto seguradoras={seguradoras} ramos={ramos} />
        </div>
      )}
      <TabelaDados
        linhas={produtos}
        colunas={colunas}
        chaveLinha={(p) => p.id}
        buscaPlaceholder="Buscar por seguradora, produto ou ramo…"
        nomeArquivo="produtos"
        vazio={
          <p className="text-muted-foreground py-8 text-center text-sm">
            Nenhum produto ainda. Cadastre quando a seguradora tiver produtos diferentes (ex.:
            “Pequeno Transportador” e “RCTR-C padrão”), inclusive os que juntam vários ramos.
          </p>
        }
      />
    </div>
  )
}
